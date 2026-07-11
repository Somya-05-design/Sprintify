import { NextRequest } from 'next/server';
import { supabase } from '@/lib/supabase';
import { getCurrentUser } from '@/lib/auth';
import { ok, fail, guard } from '@/lib/response';
import { isCompletedThisWeek } from '@/lib/dates';
import { TaskStatus } from '@/lib/types';

export async function GET(req: NextRequest) {
  return guard(async () => {
    const user = await getCurrentUser();
    if (!user) {
      return fail('Unauthorized', 401);
    }

    // Retrieve all tasks
    const { data: tasks, error } = await supabase
      .from('tasks')
      .select('status, assignee, estimate_hours, completed_date');

    if (error) {
      return fail(error.message, 500);
    }

    const statusCounts: Record<TaskStatus, number> = {
      'Backlog': 0,
      'In Progress': 0,
      'Review': 0,
      'Done': 0,
    };

    const statusHours: Record<TaskStatus, number> = {
      'Backlog': 0,
      'In Progress': 0,
      'Review': 0,
      'Done': 0,
    };

    const assigneeHours: Record<string, number> = {};
    let completedThisWeekHours = 0;

    if (tasks) {
      tasks.forEach(t => {
        const status = (t.status || 'Backlog') as TaskStatus;
        const assignee = t.assignee || 'Unassigned';
        const hours = t.estimate_hours || 0;

        // 1. Group status counts
        if (status in statusCounts) {
          statusCounts[status]++;
        }

        // 2. Group status hours
        if (status in statusHours) {
          statusHours[status] += hours;
        }

        // 3. Group assignee hours
        if (!assigneeHours[assignee]) {
          assigneeHours[assignee] = 0;
        }
        assigneeHours[assignee] += hours;

        // 4. Completed this week hours (Done column with completed date in current week Mon-Sun)
        if (status === 'Done' && isCompletedThisWeek(t.completed_date)) {
          completedThisWeekHours += hours;
        }
      });
    }

    return ok({
      statusCounts,
      statusHours,
      assigneeHours,
      completedThisWeekHours,
    });
  });
}
