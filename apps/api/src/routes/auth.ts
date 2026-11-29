import { Router } from 'express';
import { PrismaClient } from '@prisma/client';
import { ApiError, asyncHandler } from '../errors.js';
import { hashPassword, requireAuth, signToken, verifyPassword, type AuthUser } from '../auth.js';
import { requiredText } from '../validation.js';
import { clearLoginFailures, isLoginBlocked, recordLoginFailure } from '../loginLimiter.js';
import { matchTotp, newTotpSecret, totpUri } from '../totp.js';
import { accessMap } from '../access.js';

export function createAuthRouter(prisma: PrismaClient) {
  const router = Router();

  router.post('/register', asyncHandler(async (req, res) => {
    // Public sign-up is closed by default. Set ENABLE_PUBLIC_REGISTRATION=true only for initial setup.
    if (process.env.ENABLE_PUBLIC_REGISTRATION !== 'true') throw new ApiError(403, 'Self-registration is disabled');
    const email = requiredText(req.body.email, 'email').trim().toLowerCase();
    const name = requiredText(req.body.name, 'name').trim();
    const password = requiredText(req.body.password, 'password').trim();
    if (password.length < 8) throw new ApiError(400, 'password must be at least 8 characters');
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) throw new ApiError(400, 'An account with this email already exists');
    const user = await prisma.user.create({ data: { email, name, password: await hashPassword(password) } });
    const organization = await prisma.organization.findFirst({ where: { slug: 'mastercraft-auto-repair-collision' } });
    if (organization) {
      await prisma.organizationMembership.create({
        data: { organizationId: organization.id, userId: user.id, role: 'admin' },
      });
    }
    res.status(201).json({ user: publicUser(user), token: signToken({ sub: user.id, email: user.email, role: user.role, ver: user.tokenVersion }) });
  }));

  router.post('/login', asyncHandler(async (req, res) => {
    const email = requiredText(req.body.email, 'email').trim().toLowerCase();
    const password = requiredText(req.body.password, 'password').trim();
    const totpCode = typeof req.body.totpCode === 'string' ? req.body.totpCode.trim() : '';
    const ip = req.ip || 'unknown';
    if (isLoginBlocked(email, ip)) throw new ApiError(429, 'Too many failed sign-in attempts. Try again in 15 minutes.');
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !(await verifyPassword(password, user.password))) {
      recordLoginFailure(email, ip);
      throw new ApiError(401, 'Invalid email or password');
    }
    if (!(await prisma.organizationMembership.count({ where: { userId: user.id, active: true } }))) {
      throw new ApiError(403, 'This account is deactivated. Ask an owner or admin to turn it back on.');
    }
    if (user.totpEnabled) {
      if (!totpCode) throw new ApiError(401, 'Enter the 6-digit code from your authenticator app');
      // A code is accepted once: its time step must be newer than the last one used.
      const step = user.totpSecret ? matchTotp(user.totpSecret, totpCode) : null;
      if (step === null || step <= (user.totpLastStep ?? -1)) {
        recordLoginFailure(email, ip);
        throw new ApiError(401, 'Invalid authenticator code');
      }
      await prisma.user.update({ where: { id: user.id }, data: { totpLastStep: step } });
    }

    clearLoginFailures(email, ip);
    res.json({ user: publicUser(user), token: signToken({ sub: user.id, email: user.email, role: user.role, ver: user.tokenVersion }) });
  }));

  router.post('/change-password', requireAuth, asyncHandler(async (req, res) => {
    const authUser = res.locals.user as AuthUser;
    const currentPassword = requiredText(req.body.currentPassword, 'currentPassword');
    const newPassword = requiredText(req.body.newPassword, 'newPassword');
    if (newPassword.length < 8) throw new ApiError(400, 'New password must be at least 8 characters');
    const user = await prisma.user.findUnique({ where: { id: authUser.sub } });
    if (!user) throw new ApiError(401, 'Authentication required');
    if (!(await verifyPassword(currentPassword, user.password))) throw new ApiError(400, 'Current password is incorrect');
    // Bumping tokenVersion signs out every other session, including any stolen token.
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: { password: await hashPassword(newPassword), mustChangePassword: false, tokenVersion: { increment: 1 } },
    });
    res.json({
      message: 'Password changed successfully',
      token: signToken({ sub: user.id, email: user.email, role: user.role, organizationId: authUser.organizationId, ver: updated.tokenVersion }),
    });
  }));

  router.get('/session', requireAuth, asyncHandler(async (_req, res) => {
    const authUser = res.locals.user as AuthUser;
    const user = await prisma.user.findUnique({ where: { id: authUser.sub } });
    if (!user) throw new ApiError(401, 'Authentication required');
    const memberships = await prisma.organizationMembership.findMany({ where: { userId: user.id, active: true }, include: { organization: true }, orderBy: { createdAt: 'asc' } });
    const active = memberships.find((membership) => membership.organizationId === authUser.organizationId) || memberships[0];
    res.json({
      user: { ...publicUser(user), mustChangePassword: user.mustChangePassword, twoFactorEnabled: user.totpEnabled },
      organizations: memberships.map(({ organization, role }) => ({ ...organization, role })),
      activeOrganization: active ? { ...active.organization, role: active.role } : null,
      activeRole: active?.role || null,
      access: active ? accessMap(active.role, active.permissions) : {},
    });
  }));

  router.post('/2fa/setup', requireAuth, asyncHandler(async (_req, res) => {
    const authUser = res.locals.user as AuthUser;
    const user = await prisma.user.findUnique({ where: { id: authUser.sub } });
    if (!user) throw new ApiError(401, 'Authentication required');
    if (user.totpEnabled) throw new ApiError(400, 'Two-factor authentication is already on');
    const secret = newTotpSecret();
    await prisma.user.update({ where: { id: user.id }, data: { totpSecret: secret } });
    res.json({ secret, otpauthUri: totpUri(secret, user.email) });
  }));

  router.post('/2fa/enable', requireAuth, asyncHandler(async (req, res) => {
    const authUser = res.locals.user as AuthUser;
    const code = requiredText(req.body.code, 'code').trim();
    const user = await prisma.user.findUnique({ where: { id: authUser.sub } });
    if (!user) throw new ApiError(401, 'Authentication required');
    if (!user.totpSecret) throw new ApiError(400, 'Start two-factor setup first');
    if (matchTotp(user.totpSecret, code) === null) throw new ApiError(400, 'Code does not match. Enter the code currently shown in your app.');
    await prisma.user.update({ where: { id: user.id }, data: { totpEnabled: true } });
    res.json({ message: 'Two-factor authentication is on' });
  }));

  router.post('/2fa/disable', requireAuth, asyncHandler(async (req, res) => {
    const authUser = res.locals.user as AuthUser;
    const password = requiredText(req.body.password, 'password');
    const user = await prisma.user.findUnique({ where: { id: authUser.sub } });
    if (!user) throw new ApiError(401, 'Authentication required');
    if (!(await verifyPassword(password, user.password))) throw new ApiError(400, 'Password is incorrect');
    await prisma.user.update({ where: { id: user.id }, data: { totpEnabled: false, totpSecret: null } });
    res.json({ message: 'Two-factor authentication is off' });
  }));

  router.post('/organizations', requireAuth, asyncHandler(async (req, res) => {
    const authUser = res.locals.user as AuthUser;
    const name = requiredText(req.body.name, 'name');
    const slug = (String(req.body.slug || name).trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'organization');
    const organization = await prisma.organization.create({ data: { name, slug, memberships: { create: { userId: authUser.sub, role: 'owner' } } }, include: { memberships: true } });
    const membership = organization.memberships[0];
    res.status(201).json({ organization: { id: organization.id, name: organization.name, slug: organization.slug }, membership: { role: membership.role }, token: signToken({ sub: authUser.sub, email: authUser.email, role: membership.role, organizationId: organization.id, ver: authUser.ver }) });
  }));

  router.post('/organizations/:organizationId/select', requireAuth, asyncHandler(async (req, res) => {
    const authUser = res.locals.user as AuthUser;
    const organizationId = requiredText(req.params.organizationId, 'organizationId');
    const membership = await prisma.organizationMembership.findUnique({ where: { organizationId_userId: { organizationId, userId: authUser.sub } }, include: { organization: true } });
    if (!membership) throw new ApiError(403, 'You are not a member of this organization');
    res.json({ organization: { id: membership.organization.id, name: membership.organization.name, slug: membership.organization.slug }, role: membership.role, token: signToken({ sub: authUser.sub, email: authUser.email, role: membership.role, organizationId, ver: authUser.ver }) });
  }));

  return router;
}

function publicUser(user: { id: string; email: string; name: string; role: string }) {
  return { id: user.id, email: user.email, name: user.name, role: user.role };
}
