import { NextRequest } from 'next/server';
import { z } from 'zod';
import { supabase } from '@/lib/supabase';
import { getCurrentUser } from '@/lib/auth';
import { ok, fail, guard } from '@/lib/response';
import { notifyChange } from '@/lib/events';

const commentSchema = z.object({
  taskId: z.string().min(1, 'Task ID is required'),
  text: z.string().min(1, 'Comment text cannot be empty'),
});

export async function GET(req: NextRequest) {
  return guard(async () => {
    const user = await getCurrentUser();
    if (!user) {
      return fail('Unauthorized', 401);
    }

    const { searchParams } = new URL(req.url);
    const taskId = searchParams.get('taskId');

    if (!taskId) {
      return fail('Missing taskId parameter', 400);
    }

    // Retrieve comments for the task, joining user name and avatar
    const { data: comments, error } = await supabase
      .from('comments')
      .select('id, task_id, user_id, text, created_at, user:users(name, avatar)')
      .eq('task_id', taskId)
      .order('created_at', { ascending: true });

    if (error) {
      return fail(error.message, 500);
    }

    return ok(comments || []);
  });
}

export async function POST(req: NextRequest) {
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

    const validation = commentSchema.safeParse(body);
    if (!validation.success) {
      return fail(validation.error.errors[0].message, 400);
    }

    const { taskId, text } = validation.data;

    // 3. Insert comment
    const { data: newComment, error: insertErr } = await supabase
      .from('comments')
      .insert({
        task_id: taskId,
        user_id: user.userId,
        text,
      })
      .select('id, task_id, user_id, text, created_at, user:users(name, avatar)')
      .single();

    if (insertErr || !newComment) {
      return fail(insertErr?.message || 'Failed to post comment', 500);
    }

    // 4. Notify real-time event stream
    notifyChange();

    return ok(newComment, 201);
  });
}
