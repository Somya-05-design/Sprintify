import { NextRequest } from 'next/server';
import { z } from 'zod';
import { supabase } from '@/lib/supabase';
import { getCurrentUser } from '@/lib/auth';
import { ok, fail, guard } from '@/lib/response';
import { notifyChange } from '@/lib/events';

// Strict schema for updating task contents (status and position changes are forbidden here)
const patchTaskSchema = z.object({
  title: z.string().min(1).optional(),
  description: z.string().nullable().optional(),
  assignee: z.string().optional(),
  priority: z.enum(['low', 'med', 'high']).optional(),
  labels: z.array(z.string()).optional(),
  due_date: z.string().nullable().optional(),
  estimate_hours: z.number().int().nonnegative().optional(),
}).strict();

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function PATCH(req: NextRequest, { params }: RouteParams) {
  return guard(async () => {
    // 1. Authenticate user
    const user = await getCurrentUser();
    if (!user) {
      return fail('Unauthorized', 401);
    }

    // 2. Enforce Role: Manager/Admin only
    if (user.role !== 'admin' && user.role !== 'manager') {
      return fail('Forbidden: member cannot edit tasks', 403);
    }

    const { id } = await params;

    // 3. Parse and validate input
    let body;
    try {
      body = await req.json();
    } catch {
      return fail('Invalid JSON body', 400);
    }

    const validation = patchTaskSchema.safeParse(body);
    if (!validation.success) {
      return fail(validation.error.errors[0].message, 400);
    }

    const updates = validation.data;

    // 4. Retrieve current task state for assignment change detection
    const { data: currentTask, error: getErr } = await supabase
      .from('tasks')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (getErr) {
      return fail(getErr.message, 500);
    }
    if (!currentTask) {
      return fail('Task not found', 404);
    }

    // 5. Detect and log assignee change
    const oldAssignee = currentTask.assignee || 'Unassigned';
    const newAssignee = updates.assignee !== undefined ? (updates.assignee || 'Unassigned') : oldAssignee;

    if (oldAssignee !== newAssignee) {
      // If assignment changed, log action
      const action = newAssignee === 'Unassigned' ? 'unassigned' : 'assigned';
      await supabase.from('activity_log').insert({
        task_id: currentTask.id,
        user_id: user.userId,
        action: action,
        from_status: oldAssignee,
        to_status: newAssignee,
      });
    }

    // 6. Update task in database
    const { data: updatedTask, error: updateErr } = await supabase
      .from('tasks')
      .update(updates)
      .eq('id', id)
      .select('*')
      .single();

    if (updateErr) {
      return fail(updateErr.message, 500);
    }

    // 7. Notify real-time event stream
    notifyChange();

    return ok(updatedTask);
  });
}

export async function DELETE(req: NextRequest, { params }: RouteParams) {
  return guard(async () => {
    // 1. Authenticate user
    const user = await getCurrentUser();
    if (!user) {
      return fail('Unauthorized', 401);
    }

    // 2. Enforce Role: Manager/Admin only
    if (user.role !== 'admin' && user.role !== 'manager') {
      return fail('Forbidden: member cannot delete tasks', 403);
    }

    const { id } = await params;

    // 3. Get task details first (for logging deleted title)
    const { data: task, error: getErr } = await supabase
      .from('tasks')
      .select('title')
      .eq('id', id)
      .maybeSingle();

    if (getErr) {
      return fail(getErr.message, 500);
    }
    if (!task) {
      return fail('Task not found', 404);
    }

    // 4. Delete the task
    const { error: deleteErr } = await supabase
      .from('tasks')
      .delete()
      .eq('id', id);

    if (deleteErr) {
      return fail(deleteErr.message, 500);
    }

    // 5. Write activity log for deletion
    // task_id is set to null so the log entry is not cascade deleted
    // the deleted task title is saved in from_status for user-facing display
    await supabase.from('activity_log').insert({
      task_id: null,
      user_id: user.userId,
      action: 'deleted',
      from_status: task.title,
    });

    // 6. Notify real-time event stream
    notifyChange();

    return ok({ message: 'Task deleted successfully' });
  });
}
