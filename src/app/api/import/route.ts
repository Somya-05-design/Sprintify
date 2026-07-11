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
    const user = await getCurrentUser();
    if (!user) {
      return fail('Unauthorized', 401);
    }

    // 1. Read the dirty seed data from tasks.json
    const seedPath = path.join(process.cwd(), 'src/data/tasks.json');
    if (!fs.existsSync(seedPath)) {
      return fail('Seed tasks file not found', 500);
    }
    const tasksRaw = fs.readFileSync(seedPath, 'utf8');
    const dirtyTasks = JSON.parse(tasksRaw);

    // 2. Clean the tasks
    const { cleanedTasks, issuesFixed } = cleanTasks(dirtyTasks);

    // 3. Wipe existing database data (cascading deletes comments & logs related to tasks, but let's clear all)
    // Wipe comments
    const { error: clearCommentsErr } = await supabase
      .from('comments')
      .delete()
      .neq('id', '00000000-0000-0000-0000-000000000000');
    if (clearCommentsErr) {
      return fail(`Failed to clear comments: ${clearCommentsErr.message}`, 500);
    }

    // Wipe activity logs
    const { error: clearLogsErr } = await supabase
      .from('activity_log')
      .delete()
      .neq('id', '00000000-0000-0000-0000-000000000000');
    if (clearLogsErr) {
      return fail(`Failed to clear activity logs: ${clearLogsErr.message}`, 500);
    }

    // Wipe tasks
    const { error: clearTasksErr } = await supabase
      .from('tasks')
      .delete()
      .neq('id', '');
    if (clearTasksErr) {
      return fail(`Failed to clear tasks: ${clearTasksErr.message}`, 500);
    }

    // 4. Insert the cleaned tasks (including mapping fields)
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
      created_by: user.userId // Associate the creator with the importing user
    }));

    const { error: insertErr } = await supabase
      .from('tasks')
      .insert(dbTasks);

    if (insertErr) {
      return fail(`Failed to insert tasks: ${insertErr.message}`, 500);
    }

    // 5. Log activity
    const { error: logErr } = await supabase
      .from('activity_log')
      .insert({
        user_id: user.userId,
        action: 'imported'
      });

    if (logErr) {
      console.error('Failed to log import activity:', logErr.message);
    }

    // 6. Notify real-time stream that changes occurred
    notifyChange();

    return ok({
      issuesFixed,
      tasksLoaded: cleanedTasks.length
    });
  });
}
