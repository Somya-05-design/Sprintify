import { cookies } from 'next/headers';
import { verifyJWT } from './jwt';
import { JWTPayload } from './types';

/**
 * Server-side utility to get the authenticated user from cookies.
 * Compatible with Next.js 15.
 */
export async function getCurrentUser(): Promise<JWTPayload | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get('token')?.value;
    if (!token) {
      return null;
    }
    return await verifyJWT(token);
  } catch (error) {
    return null;
  }
}
