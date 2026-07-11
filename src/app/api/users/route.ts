import { NextRequest } from 'next/server';
import { supabase } from '@/lib/supabase';
import { getCurrentUser } from '@/lib/auth';
import { ok, fail, guard } from '@/lib/response';

export async function GET(req: NextRequest) {
  return guard(async () => {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return fail('Unauthorized', 401);
    }

    // Retrieve all users for the assignee dropdown selection
    const { data: users, error } = await supabase
      .from('users')
      .select('id, name, email, role, avatar')
      .order('name', { ascending: true });

    if (error) {
      return fail(error.message, 500);
    }

    return ok(users || []);
  });
}
