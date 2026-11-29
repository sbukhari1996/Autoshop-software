import { Router } from 'express';
import { randomBytes } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';
import { ApiError, asyncHandler } from '../errors.js';
import { hashPassword, roles, type OrganizationRole } from '../auth.js';
import { requiredText } from '../validation.js';

// Random temporary password, shown to the admin once. The user must replace it at first sign-in.
function temporaryPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  return Array.from(randomBytes(16), (byte) => chars[byte % chars.length]).join('');
}

// Owner/admin only: enforced in protectMutations (requiredRoles).
export function createAdminRouter(prisma: PrismaClient) {
  const router = Router();

  router.get('/users', asyncHandler(async (_req, res) => {
    const organizationId = res.locals.membership.organizationId as string;
    const memberships = await prisma.organizationMembership.findMany({ where: { organizationId }, include: { user: true }, orderBy: { createdAt: 'asc' } });
    res.json(memberships.map(({ user, role }) => ({
      id: user.id,
      name: user.name,
      email: user.email,
      role,
      twoFactorEnabled: user.totpEnabled,
      mustChangePassword: user.mustChangePassword,
    })));
  }));

  router.post('/users', asyncHandler(async (req, res) => {
    const organizationId = res.locals.membership.organizationId as string;
    const actorRole = res.locals.membership.role as OrganizationRole;
    const email = requiredText(req.body.email, 'email').trim().toLowerCase();
    const name = requiredText(req.body.name, 'name').trim();
    const role = requiredText(req.body.role, 'role') as OrganizationRole;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ApiError(400, 'email is not valid');
    if (!roles.includes(role)) throw new ApiError(400, 'role is not valid');
    if (role === 'owner' && actorRole !== 'owner') throw new ApiError(403, 'Only an owner can add another owner');
    if (await prisma.user.findUnique({ where: { email } })) throw new ApiError(409, 'An account with this email already exists');
    const password = temporaryPassword();
    const user = await prisma.user.create({ data: { email, name, password: await hashPassword(password), mustChangePassword: true } });
    await prisma.organizationMembership.create({ data: { organizationId, userId: user.id, role } });
    res.status(201).json({ user: { id: user.id, email, name, role }, temporaryPassword: password });
  }));

  router.post('/users/:userId/reset-password', asyncHandler(async (req, res) => {
    const organizationId = res.locals.membership.organizationId as string;
    const actorRole = res.locals.membership.role as OrganizationRole;
    const userId = requiredText(req.params.userId, 'userId');
    const membership = await prisma.organizationMembership.findUnique({ where: { organizationId_userId: { organizationId, userId } } });
    if (!membership) throw new ApiError(404, 'User not found in this organization');
    if (membership.role === 'owner' && actorRole !== 'owner') throw new ApiError(403, 'Only an owner can reset another owner');
    const password = temporaryPassword();
    // tokenVersion bump signs the user out everywhere until they set the new password.
    await prisma.user.update({
      where: { id: userId },
      data: { password: await hashPassword(password), mustChangePassword: true, tokenVersion: { increment: 1 } },
    });
    res.json({ temporaryPassword: password });
  }));

  return router;
}
