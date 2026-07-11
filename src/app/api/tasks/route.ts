import { NextRequest } from 'next/server';
import { z } from 'zod';
import { supabase } from '@/lib/supabase';
import { getCurrentUser } from '@/lib/auth';
import { ok, fail, guard } from '@/lib/response';
import { notifyChange } from '@/lib/events';

export async function GET(req: NextRequest) {
  return guard(async () => {
    const user = await getCurrentUser();
    if (!user) {
      return fail('Unauthorized', 401);
    }

    const { data: tasks, error } = await supabase
      .from('tasks')
      .select('*')
      .order('position', { ascending: true });

    if (error) {
      return fail(error.message, 500);
    }

    return ok(tasks || []);
  });
}

const createTaskSchema = z.object({
  title: z.string().min(1, 'Title is required'),
  description: z.string().optional().default(''),
  status: z.enum(['Backlog', 'In Progress', 'Review', 'Done']).optional().default('Backlog'),
  assignee: z.string().optional().default('Unassigned'),
  priority: z.enum(['low', 'med', 'high']).optional().default('low'),
  labels: z.array(z.string()).optional().default([]),
  due_date: z.string().nullable().optional(),
  estimate_hours: z.number().int().nonnegative().optional().default(0),
});

export async function POST(req: NextRequest) {
  return guard(async () => {
    // 1. Authenticate user
    const user = await getCurrentUser();
    if (!user) {
      return fail('Unauthorized', 401);
    }

    // 2. Enforce Role: Manager/Admin only
    if (user.role !== 'admin' && user.role !== 'manager') {
      return fail('Forbidden: member cannot create tasks', 403);
    }

    // 3. Parse and validate input
    let body;
    try {
      body = await req.json();
    } catch {
      return fail('Invalid JSON body', 400);
    }

    const validation = createTaskSchema.safeParse(body);
    if (!validation.success) {
      return fail(validation.error.errors[0].message, 400);
    }

    const {
      title,
      description,
      status,
      assignee,
      priority,
      labels,
      due_date,
      estimate_hours,
    } = validation.data;

    // 4. Enforce WIP limits
    if (status === 'In Progress' || status === 'Review') {
      const limit = status === 'In Progress' ? 5 : 3;
      const { count, error: countErr } = await supabase
        .from('tasks')
        .select('id', { count: 'exact', head: true })
        .eq('status', status);

      if (countErr) {
        return fail(countErr.message, 500);
      }

      if (count !== null && count >= limit) {
        return fail(`WIP Limit Exceeded: The ${status} column is full (max ${limit} tasks)`, 409);
      }
    }

    // 5. Generate next unique ID (TASK-XXX format)
    const { data: allIds, error: idQueryErr } = await supabase
      .from('tasks')
      .select('id');

    if (idQueryErr) {
      return fail(idQueryErr.message, 500);
    }

    let maxNum = 40; // Default max from seed data
    if (allIds && allIds.length > 0) {
      allIds.forEach(item => {
        const match = item.id.match(/^TASK-(\d+)$/);
        if (match) {
          const num = parseInt(match[1], 10);
          if (num > maxNum) {
            maxNum = num;
          }
        }
      });
    }
    const generatedId = `TASK-${String(maxNum + 1).padStart(3, '0')}`;

    // 6. Calculate position (at the end of target column)
    const { count: colCount, error: posQueryErr } = await supabase
      .from('tasks')
      .select('id', { count: 'exact', head: true })
      .eq('status', status);

    if (posQueryErr) {
      return fail(posQueryErr.message, 500);
    }
    const finalPosition = colCount || 0;

    // 7. Completed date rule
    const completedDate = status === 'Done' ? new Date().toISOString().split('T')[0] : null;

    // 8. Insert new task
    const newTask = {
      id: generatedId,
      title,
      description: description || null,
      status,
      assignee,
      priority,
      labels,
      due_date: due_date || null,
      estimate_hours,
      completed_date: completedDate,
      position: finalPosition,
      has_warning: false,
      created_by: user.userId,
    };

    const { error: insertErr } = await supabase
      .from('tasks')
      .insert(newTask);

    if (insertErr) {
      return fail(insertErr.message, 500);
    }

    // 9. Write activity logs (created activity)
    await supabase.from('activity_log').insert({
      task_id: generatedId,
      user_id: user.userId,
      action: 'created',
    });

    // Write assignment activity if task is assigned initially
    if (assignee && assignee !== 'Unassigned') {
      await supabase.from('activity_log').insert({
        task_id: generatedId,
        user_id: user.userId,
        action: 'assigned',
        from_status: 'Unassigned',
        to_status: assignee,
      });
    }

    // 10. Notify real-time event stream
    notifyChange();

    return ok(newTask, 201);
  });
}
