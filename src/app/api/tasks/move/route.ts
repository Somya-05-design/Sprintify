import { NextRequest } from 'next/server';
import { z } from 'zod';
import { supabase } from '@/lib/supabase';
import { getCurrentUser } from '@/lib/auth';
import { ok, fail, guard } from '@/lib/response';
import { notifyChange } from '@/lib/events';
import { TaskStatus } from '@/lib/types';

const moveTaskSchema = z.object({
  id: z.string().min(1, 'Task ID is required'),
  toStatus: z.enum(['Backlog', 'In Progress', 'Review', 'Done']),
  toPosition: z.number().int().nonnegative(),
});

export async function PATCH(req: NextRequest) {
  return guard(async () => {
    // 1. Authenticate user
    const user = await getCurrentUser();
    if (!user) {
      return fail('Unauthorized', 401);
    }

    // 2. Parse and validate input
    let body;
    try {
      body = await req.json();
    } catch {
      return fail('Invalid JSON body', 400);
    }

    const validation = moveTaskSchema.safeParse(body);
    if (!validation.success) {
      return fail(validation.error.errors[0].message, 400);
    }

    const { id, toStatus, toPosition } = validation.data;

    // 3. Fetch current task details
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

    const fromStatus = currentTask.status as TaskStatus;
    const fromPosition = currentTask.position;

    // 4. Role-based verification for Done column
    // Members are forbidden from moving tasks in or out of the Done column (Done is manager/admin only)
    if (user.role === 'member') {
      if (fromStatus === 'Done' || toStatus === 'Done') {
        if (fromStatus !== toStatus) {
          return fail('Forbidden: member cannot move tasks into or out of the Done column', 403);
        }
      }
    }

    // 5. Same-column vs Cross-column move
    if (fromStatus === toStatus) {
      // --- SAME COLUMN REORDER ---
      const { data: columnTasks, error: fetchErr } = await supabase
        .from('tasks')
        .select('*')
        .eq('status', fromStatus)
        .order('position', { ascending: true });

      if (fetchErr || !columnTasks) {
        return fail(fetchErr?.message || 'Failed to fetch tasks', 500);
      }

      // Reorder tasks array
      const remainingTasks = columnTasks.filter((t: any) => t.id !== id);
      const targetIdx = Math.max(0, Math.min(toPosition, remainingTasks.length));
      remainingTasks.splice(targetIdx, 0, currentTask);

      // Save updated positions
      for (let i = 0; i < remainingTasks.length; i++) {
        await supabase
          .from('tasks')
          .update({ position: i })
          .eq('id', remainingTasks[i].id);
      }

      // Log activity
      await supabase.from('activity_log').insert({
        task_id: id,
        user_id: user.userId,
        action: 'reordered',
        from_status: fromStatus,
        to_status: toStatus,
      });

    } else {
      // --- CROSS COLUMN MOVE ---
      // Enforce WIP Limits on target column
      if (toStatus === 'In Progress' || toStatus === 'Review') {
        const limit = toStatus === 'In Progress' ? 5 : 3;
        const { count, error: countErr } = await supabase
          .from('tasks')
          .select('id', { count: 'exact', head: true })
          .eq('status', toStatus);

        if (countErr) {
          return fail(countErr.message, 500);
        }

        if (count !== null && count >= limit) {
          return fail(`WIP Limit Exceeded: The ${toStatus} column is full (max ${limit} tasks)`, 409);
        }
      }

      // 1. Shift down & Reindex source column
      const { data: sourceTasks, error: srcFetchErr } = await supabase
        .from('tasks')
        .select('*')
        .eq('status', fromStatus)
        .filter('id', 'neq', id)
        .order('position', { ascending: true });

      if (srcFetchErr || !sourceTasks) {
        return fail(srcFetchErr?.message || 'Failed to fetch source tasks', 500);
      }

      for (let i = 0; i < sourceTasks.length; i++) {
        await supabase
          .from('tasks')
          .update({ position: i })
          .eq('id', sourceTasks[i].id);
      }

      // 2. Shift up & Reindex target column
      const { data: targetTasks, error: tgtFetchErr } = await supabase
        .from('tasks')
        .select('*')
        .eq('status', toStatus)
        .order('position', { ascending: true });

      if (tgtFetchErr || !targetTasks) {
        return fail(tgtFetchErr?.message || 'Failed to fetch target tasks', 500);
      }

      const targetIdx = Math.max(0, Math.min(toPosition, targetTasks.length));
      targetTasks.splice(targetIdx, 0, currentTask);

      for (let i = 0; i < targetTasks.length; i++) {
        const isMovedTask = targetTasks[i].id === id;
        const updates: any = { position: i };
        
        if (isMovedTask) {
          updates.status = toStatus;
          // Completed date business logic
          if (toStatus === 'Done') {
            updates.completed_date = new Date().toISOString().split('T')[0];
          } else if (fromStatus === 'Done') {
            updates.completed_date = null;
          }
        }

        await supabase
          .from('tasks')
          .update(updates)
          .eq('id', targetTasks[i].id);
      }

      // Log activity (completed if toStatus is Done, otherwise moved)
      const action = toStatus === 'Done' ? 'completed' : 'moved';
      await supabase.from('activity_log').insert({
        task_id: id,
        user_id: user.userId,
        action: action,
        from_status: fromStatus,
        to_status: toStatus,
      });
    }

    // 6. Notify real-time event stream
    notifyChange();

    return ok({ message: 'Task moved successfully' });
  });
}
