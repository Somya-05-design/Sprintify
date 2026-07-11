import { NextRequest } from 'next/server';
import { supabase } from '@/lib/supabase';
import { getCurrentUser } from '@/lib/auth';
import { ok, fail, guard } from '@/lib/response';

export async function GET(req: NextRequest) {
  return guard(async () => {
    const user = await getCurrentUser();
    if (!user) {
      return fail('Unauthorized', 401);
    }

    // Query latest 50 logs joining user (for actor) and task (for context details)
    const { data: logs, error } = await supabase
      .from('activity_log')
      .select('id, task_id, user_id, action, from_status, to_status, created_at, user:users(name, avatar), task:tasks(title)')
      .order('created_at', { ascending: false })
      .limit(50);

    if (error) {
      return fail(error.message, 500);
    }

    return ok(logs || []);
  });
}
