import assert from 'node:assert/strict';
import test from 'node:test';
import { NO_ACCESS, READ_ONLY, accessError, moduleFor, validPermissions } from '../src/access.js';

test('role defaults decide what each role can see and change', () => {
  assert.equal(accessError('POST', '/claims', 'technician', null), null);
  assert.equal(accessError('GET', '/finance/payroll', 'technician', null), NO_ACCESS);
  assert.equal(accessError('GET', '/parts', 'technician', null), null);
  assert.equal(accessError('POST', '/parts', 'technician', null), READ_ONLY);
  assert.equal(accessError('GET', '/claims', 'viewer', null), null);
  assert.equal(accessError('POST', '/claims', 'viewer', null), READ_ONLY);
  assert.equal(accessError('GET', '/admin/users', 'manager', null), NO_ACCESS);
});

test('per-user overrides win over the role, and owner is always full', () => {
  const perms = { bookkeeping: 'read', claims: 'none' };
  assert.equal(accessError('GET', '/finance/entries', 'manager', perms), null);
  assert.equal(accessError('POST', '/finance/entries', 'manager', perms), READ_ONLY);
  assert.equal(accessError('GET', '/claims', 'manager', perms), NO_ACCESS);
  assert.equal(accessError('POST', '/admin/users', 'owner', { team: 'none' }), null);
});

test('unknown paths need owner or admin; sign-in paths are open', () => {
  assert.equal(moduleFor('/mystery'), 'team');
  assert.equal(accessError('POST', '/mystery', 'manager', null), NO_ACCESS);
  assert.equal(accessError('GET', '/auth/session', 'viewer', null), null);
});

test('permission input is validated', () => {
  assert.equal(validPermissions(null), null);
  assert.deepEqual(validPermissions({ claims: 'read' }), { claims: 'read' });
  assert.throws(() => validPermissions({ nope: 'read' }));
  assert.throws(() => validPermissions({ claims: 'admin' }));
  assert.throws(() => validPermissions(['read']));
});
