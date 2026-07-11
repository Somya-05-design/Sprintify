import { SignJWT, jwtVerify } from 'jose';
import { JWTPayload } from './types';

const secret = new TextEncoder().encode(
  process.env.JWT_SECRET || 'default-sprintify-jwt-secret-key-32chars'
);

/**
 * Signs a JWT with the user details. Valid for 2 hours.
 */
export async function signJWT(payload: JWTPayload): Promise<string> {
  return await new SignJWT({ ...payload })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('2h')
    .sign(secret);
}

/**
 * Verifies a JWT. Returns the payload or null if invalid/expired.
 */
export async function verifyJWT(token: string): Promise<JWTPayload | null> {
  try {
    const { payload } = await jwtVerify(token, secret);
    return payload as unknown as JWTPayload;
  } catch (error) {
    return null;
  }
}
