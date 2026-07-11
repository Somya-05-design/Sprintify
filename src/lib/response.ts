import { NextResponse } from 'next/server';

/**
 * Standard success response wrapper: { ok: true, data }
 */
export function ok<T>(data: T, status: number = 200) {
  return NextResponse.json({ ok: true, data }, { status });
}

/**
 * Standard error response wrapper: { ok: false, error }
 */
export function fail(error: string, status: number = 400) {
  return NextResponse.json({ ok: false, error }, { status });
}

/**
 * Higher-order helper to catch unhandled errors and format them as 500 failures.
 */
export async function guard(fn: () => Promise<NextResponse>) {
  try {
    return await fn();
  } catch (error: any) {
    console.error('API execution failed:', error);
    return fail(error.message || 'Internal Server Error', 500);
  }
}
