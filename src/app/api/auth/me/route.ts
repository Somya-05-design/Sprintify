import { NextRequest } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { ok, fail, guard } from '@/lib/response';

export async function GET(req: NextRequest) {
  return guard(async () => {
    const user = await getCurrentUser();
    if (!user) {
      return fail('Unauthorized', 401);
    }
    return ok(user);
  });
}
