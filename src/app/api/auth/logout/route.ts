import { NextRequest } from 'next/server';
import { ok, guard } from '@/lib/response';
import { cookies } from 'next/headers';

export async function POST(req: NextRequest) {
  return guard(async () => {
    const cookieStore = await cookies();
    cookieStore.set('token', '', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      maxAge: 0, // Delete the cookie immediately
      path: '/',
      sameSite: 'lax',
    });

    return ok({ message: 'Logged out successfully' });
  });
}
