import { NextRequest } from 'next/server';
import fs from 'fs';
import path from 'path';
import { supabase } from '@/lib/supabase';
import { getCurrentUser } from '@/lib/auth';
import { cleanTasks } from '@/lib/clean';
import { ok, fail, guard } from '@/lib/response';
import { notifyChange } from '@/lib/events';

export async function POST(req: NextRequest) {
  return guard(async () => {
    // 1. Authenticate user
    const user = await getCurrentUser();
    if (!user) {
      return fail('Unauthorized', 401);
    }

    // 2. Read dirty tasks JSON
    const seedPath = path.join(process.cwd(), 'src/data/tasks.json');
    if (!fs.existsSync(seedPath)) {
      return fail('Seed tasks file not found', 500);
    }
    const tasksRaw = fs.readFileSync(seedPath, 'utf8');
    const dirtyTasks = JSON.parse(tasksRaw);

    // 3. Run cleaning pipeline
    const { cleanedTasks, issuesFixed } = cleanTasks(dirtyTasks);

    // 4. Wipe comments, logs, and tasks
    await supabase.from('comments').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    await supabase.from('activity_log').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    await supabase.from('tasks').delete().neq('id', '');

    // 5. Insert cleaned tasks
    const dbTasks = cleanedTasks.map(t => ({
      id: t.id,
      title: t.title,
      description: t.description || null,
      status: t.status,
      assignee: t.assignee,
      priority: t.priority,
      labels: t.labels,
      due_date: t.due_date || null,
      estimate_hours: t.estimate_hours,
      completed_date: t.completed_date || null,
      position: t.position,
      has_warning: t.has_warning,
      created_by: user.userId
    }));

    const { error: insertErr } = await supabase
      .from('tasks')
      .insert(dbTasks);

    if (insertErr) {
      return fail(`Failed to insert tasks: ${insertErr.message}`, 500);
    }

    // 6. Log reset activity
    const { error: logErr } = await supabase
      .from('activity_log')
      .insert({
        user_id: user.userId,
        action: 'reset'
      });

    if (logErr) {
      console.error('Failed to log reset activity:', logErr.message);
    }

    // 7. Notify real-time stream that changes occurred
    notifyChange();

    return ok({
      issuesFixed,
      tasksLoaded: cleanedTasks.length
    });
  });
}
