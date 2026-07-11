import { NextRequest } from 'next/server';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { supabase } from '@/lib/supabase';
import { signJWT } from '@/lib/jwt';
import { ok, fail, guard } from '@/lib/response';
import { cookies } from 'next/headers';

const signupSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  email: z.string().email('Invalid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

export async function POST(req: NextRequest) {
  return guard(async () => {
    let body;
    try {
      body = await req.json();
    } catch {
      return fail('Invalid JSON body', 400);
    }

    const result = signupSchema.safeParse(body);
    if (!result.success) {
      return fail(result.error.errors[0].message, 400);
    }

    const { name, email, password } = result.data;

    // Check if user already exists
    const { data: existingUsers, error: checkError } = await supabase
      .from('users')
      .select('id')
      .eq('email', email);

    if (checkError) {
      return fail(checkError.message, 500);
    }

    if (existingUsers && existingUsers.length > 0) {
      return fail('Email already in use', 400);
    }

    // Hash password
    const salt = bcrypt.genSaltSync(10);
    const hash = bcrypt.hashSync(password, salt);

    // Insert user, forcing role to 'member'
    const { data: newUser, error } = await supabase
      .from('users')
      .insert({
        name,
        email,
        password_hash: hash,
        role: 'member', // Forced role to member
        avatar: `https://api.dicebear.com/7.x/adventurer/svg?seed=${encodeURIComponent(name)}`,
      })
      .select('id, name, email, role, avatar, created_at')
      .single();

    if (error || !newUser) {
      return fail(error?.message || 'Failed to create user', 500);
    }

    // Sign JWT
    const token = await signJWT({
      userId: newUser.id,
      email: newUser.email,
      name: newUser.name,
      role: newUser.role as any,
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

    return ok(newUser, 201);
  });
}
