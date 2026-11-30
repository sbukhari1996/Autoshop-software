import { Router } from 'express';
import { randomBytes } from 'node:crypto';
import { Prisma, type PrismaClient } from '@prisma/client';
import { ApiError, asyncHandler } from '../errors.js';
import { hashPassword, roles, type AuthUser, type OrganizationRole } from '../auth.js';
import { requiredText } from '../validation.js';
import { accessMap, validPermissions } from '../access.js';

// Random temporary password, shown to the admin once. The user must replace it at first sign-in.
function temporaryPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  return Array.from(randomBytes(16), (byte) => chars[byte % chars.length]).join('');
}

// Section access is enforced in protectMutations (module "team": read to view, write to change).
export function createAdminRouter(prisma: PrismaClient) {
  const router = Router();

  async function targetMembership(organizationId: string, userId: string, actorRole: OrganizationRole) {
    const membership = await prisma.organizationMembership.findUnique({ where: { organizationId_userId: { organizationId, userId } } });
    if (!membership) throw new ApiError(404, 'User not found in this organization');
    if (membership.role === 'owner' && actorRole !== 'owner') throw new ApiError(403, 'Only an owner can change another owner');
    return membership;
  }

  // The shop must keep at least one active owner, so it can never be locked out.
  async function keepAnotherOwner(organizationId: string, membership: { role: string; active: boolean }) {
    if (membership.role !== 'owner' || !membership.active) return;
    const owners = await prisma.organizationMembership.count({ where: { organizationId, role: 'owner', active: true } });
    if (owners <= 1) throw new ApiError(400, 'Keep at least one active owner in the shop');
  }

  router.get('/users', asyncHandler(async (_req, res) => {
    const organizationId = res.locals.membership.organizationId as string;
    const memberships = await prisma.organizationMembership.findMany({ where: { organizationId }, include: { user: true }, orderBy: { createdAt: 'asc' } });
    res.json(memberships.map(({ user, role, active, permissions }) => ({
      id: user.id,
      name: user.name,
      email: user.email,
      role,
      active,
      permissions,
      access: accessMap(role, permissions),
      roleAccess: accessMap(role, null),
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

  // Change section access and/or turn the account on or off in this shop.
  router.patch('/users/:userId', asyncHandler(async (req, res) => {
    const organizationId = res.locals.membership.organizationId as string;
    const actorRole = res.locals.membership.role as OrganizationRole;
    const actorId = (res.locals.user as AuthUser).sub;
    const userId = requiredText(req.params.userId, 'userId');
    const membership = await targetMembership(organizationId, userId, actorRole);
    const data: Prisma.OrganizationMembershipUpdateInput = {};
    if (req.body.active !== undefined) {
      if (typeof req.body.active !== 'boolean') throw new ApiError(400, 'active must be true or false');
      if (!req.body.active) {
        if (userId === actorId) throw new ApiError(400, 'You cannot deactivate your own account');
        await keepAnotherOwner(organizationId, { role: membership.role, active: membership.active && true });
      }
      data.active = req.body.active;
    }
    if (req.body.permissions !== undefined) {
      if (membership.role === 'owner') throw new ApiError(400, 'An owner always has full access');
      let permissions;
      try { permissions = validPermissions(req.body.permissions); } catch (error) { throw new ApiError(400, (error as Error).message); }
      data.permissions = permissions === null ? Prisma.DbNull : permissions;
    }
    if (!Object.keys(data).length) throw new ApiError(400, 'Nothing to change');
    const updated = await prisma.organizationMembership.update({ where: { id: membership.id }, data });
    res.json({ id: userId, active: updated.active, permissions: updated.permissions, access: accessMap(updated.role, updated.permissions) });
  }));

  // Removes the user from this shop only. Their login stays, so other shops are unaffected.
  router.delete('/users/:userId', asyncHandler(async (req, res) => {
    const organizationId = res.locals.membership.organizationId as string;
    const actorRole = res.locals.membership.role as OrganizationRole;
    const actorId = (res.locals.user as AuthUser).sub;
    const userId = requiredText(req.params.userId, 'userId');
    if (userId === actorId) throw new ApiError(400, 'You cannot remove your own account');
    const membership = await targetMembership(organizationId, userId, actorRole);
    await keepAnotherOwner(organizationId, membership);
    await prisma.organizationMembership.delete({ where: { id: membership.id } });
    res.status(204).send();
  }));

  router.post('/users/:userId/reset-password', asyncHandler(async (req, res) => {
    const organizationId = res.locals.membership.organizationId as string;
    const actorRole = res.locals.membership.role as OrganizationRole;
    const userId = requiredText(req.params.userId, 'userId');
    await targetMembership(organizationId, userId, actorRole);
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
