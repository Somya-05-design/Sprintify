import { NextRequest } from 'next/server';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { supabase } from '@/lib/supabase';
import { signJWT } from '@/lib/jwt';
import { ok, fail, guard } from '@/lib/response';
import { cookies } from 'next/headers';

const loginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
});

export async function POST(req: NextRequest) {
  return guard(async () => {
    let body;
    try {
      body = await req.json();
    } catch {
      return fail('Invalid JSON body', 400);
    }

    const result = loginSchema.safeParse(body);
    if (!result.success) {
      return fail(result.error.errors[0].message, 400);
    }

    const { email, password } = result.data;

    // Get user by email
    const { data: user, error } = await supabase
      .from('users')
      .select('*')
      .eq('email', email)
      .maybeSingle();

    if (error) {
      return fail(error.message, 500);
    }

    if (!user) {
      return fail('Invalid email or password', 401);
    }

    // Verify password
    const passwordValid = bcrypt.compareSync(password, user.password_hash);
    if (!passwordValid) {
      return fail('Invalid email or password', 401);
    }

    // Sign JWT
    const token = await signJWT({
      userId: user.id,
      email: user.email,
      name: user.name,
      role: user.role as any,
    });

    // Set token cookie
    const cookieStore = await cookies();
    cookieStore.set('token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      maxAge: 7200, // 2 hours
      path: '/',
      sameSite: 'lax',
    });

    // Return user info (omit password_hash)
    const { password_hash, ...userResponse } = user;
    return ok(userResponse);
  });
}
