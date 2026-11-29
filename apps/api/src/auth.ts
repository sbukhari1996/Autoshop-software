import { createHmac, randomBytes, pbkdf2, timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { promisify } from 'node:util';
import { ApiError } from './errors.js';
import { runForOrganization } from './tenant.js';
import type { PrismaClient } from '@prisma/client';

const deriveKey = promisify(pbkdf2);
// Shorter than before. Password changes and resets also revoke every token (see tokenVersion).
const tokenLifetimeSeconds = 60 * 60 * 8;

type TokenPayload = { sub: string; email: string; role: string; exp: number; ver: number; organizationId?: string };
export const roles = ['owner', 'admin', 'manager', 'technician', 'parts_clerk', 'viewer'] as const;
export type OrganizationRole = typeof roles[number];

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const derived = await deriveKey(password, salt, 120000, 32, 'sha256');
  return `pbkdf2_sha256$120000$${salt.toString('base64url')}$${derived.toString('base64url')}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [algorithm, iterationsText, saltText, digestText] = stored.split('$');
  if (algorithm !== 'pbkdf2_sha256' || !iterationsText || !saltText || !digestText) return false;
  const derived = await deriveKey(password, Buffer.from(saltText, 'base64url'), Number(iterationsText), 32, 'sha256');
  const expected = Buffer.from(digestText, 'base64url');
  return expected.length === derived.length && timingSafeEqual(expected, derived);
}

const devSecret = 'local-development-auth-secret-change-me';

if (process.env.NODE_ENV === 'production' && (!process.env.AUTH_SECRET || process.env.AUTH_SECRET.length < 32)) {
  throw new Error('AUTH_SECRET must be set to at least 32 characters in production');
}

function secret() {
  return process.env.AUTH_SECRET || devSecret;
}

let authPrisma: PrismaClient | null = null;
export function setAuthPrisma(prisma: PrismaClient) {
  authPrisma = prisma;
}

export function signToken(payload: Omit<TokenPayload, 'exp'>): string {
  const body = Buffer.from(JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + tokenLifetimeSeconds })).toString('base64url');
  const signature = createHmac('sha256', secret()).update(body).digest('base64url');
  return `${body}.${signature}`;
}

function readToken(token: string): TokenPayload | null {
  const [body, signature] = token.split('.');
  if (!body || !signature) return null;
  const expected = createHmac('sha256', secret()).update(body).digest();
  const received = Buffer.from(signature, 'base64url');
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString()) as TokenPayload;
    return payload.exp > Math.floor(Date.now() / 1000) ? payload : null;
  } catch {
    return null;
  }
}

export function readAuthToken(token: string): TokenPayload | null {
  return readToken(token);
}

// Pages a user may open while a temporary password still has to be replaced.
const passwordChangeExempt = new Set(['/api/auth/change-password', '/api/auth/session']);

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.header('authorization');
  const payload = header?.startsWith('Bearer ') ? readToken(header.slice(7)) : null;
  if (!payload || !authPrisma) return next(new ApiError(401, 'Authentication required'));
  try {
    const user = await authPrisma.user.findUnique({ where: { id: payload.sub }, select: { tokenVersion: true, mustChangePassword: true } });
    if (!user || user.tokenVersion !== payload.ver) return next(new ApiError(401, 'Your session has ended. Sign in again.'));
    if (user.mustChangePassword && !passwordChangeExempt.has(req.originalUrl.split('?')[0])) {
      return next(new ApiError(403, 'Set a new password before continuing'));
    }
  } catch (error) {
    return next(error);
  }
  res.locals.user = payload;
  return next();
}

export function requireRole(...allowed: OrganizationRole[]) {
  return (_req: Request, res: Response, next: NextFunction) => {
    const role = res.locals.membership?.role;
    if (!role || !allowed.includes(role)) return next(new ApiError(403, 'Insufficient organization permissions'));
    return next();
  };
}

// Role rules applied to every API request, so the server enforces them even if the screen hides a button.
export function requiredRoles(method: string, path: string): OrganizationRole[] | null {
  if (path.startsWith('/admin')) return ['owner', 'admin'];
  if (/^\/finance\/(employees|payroll|bank|reconciliation|tax)/.test(path)) return ['owner', 'admin'];
  if (path.startsWith('/finance')) return ['owner', 'admin', 'manager'];
  if (method !== 'GET') return ['owner', 'admin', 'manager', 'technician', 'parts_clerk'];
  return null;
}

export function protectMutations(prisma: PrismaClient) {
  return (req: Request, res: Response, next: NextFunction) => {
    // Every API route requires a signed token and an active membership, reads included.
    // Only CORS preflight, the health check and the auth routes (which enforce their own rules) are public.
    if (req.method === 'OPTIONS' || req.path === '/health' || req.path.startsWith('/auth')) return next();
    return requireAuth(req, res, (error) => {
      if (error) return next(error);
      const authUser = res.locals.user as TokenPayload;
      void prisma.organizationMembership.findFirst({
        where: { userId: authUser.sub, ...(authUser.organizationId ? { organizationId: authUser.organizationId } : {}) },
        orderBy: { createdAt: 'asc' },
      }).then((membership) => {
        if (!membership) return next(new ApiError(403, 'An active organization membership is required'));
        const allowed = requiredRoles(req.method, req.path);
        if (allowed && !allowed.includes(membership.role as OrganizationRole)) {
          return next(new ApiError(403, 'Your role cannot do this'));
        }
        res.locals.membership = membership;
        return runForOrganization(membership.organizationId, () => next());
      }).catch(next);
    });
  };
}

export type AuthUser = TokenPayload;
