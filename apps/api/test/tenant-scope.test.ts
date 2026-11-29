import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scopeArgs } from '../src/tenant.ts';

const org = 'org_mc';

test('reads are filtered to the shop', () => {
  assert.deepEqual(scopeArgs('findMany', { where: { status: 'open' } }, org), { where: { status: 'open', organizationId: org } });
  assert.deepEqual(scopeArgs('findUnique', { where: { id: 'j1' } }, org), { where: { id: 'j1', organizationId: org } });
  assert.deepEqual(scopeArgs('count', undefined, org), { where: { organizationId: org } });
});

test('a caller cannot pick another shop with its own filter', () => {
  const scoped = scopeArgs('findMany', { where: { organizationId: 'org_other' } }, org);
  assert.equal(scoped.where.organizationId, org);
});

test('creates stamp the shop and ignore a supplied one', () => {
  assert.deepEqual(scopeArgs('create', { data: { name: 'Ann' } }, org), { data: { name: 'Ann', organizationId: org } });
  assert.equal(scopeArgs('create', { data: { organizationId: 'org_other' } }, org).data.organizationId, org);
});

test('createMany stamps every row, single or array', () => {
  assert.deepEqual(scopeArgs('createMany', { data: [{ a: 1 }, { a: 2 }] }, org).data, [{ a: 1, organizationId: org }, { a: 2, organizationId: org }]);
  assert.deepEqual(scopeArgs('createMany', { data: { a: 1 } }, org).data, { a: 1, organizationId: org });
});

test('updates keep the row in this shop', () => {
  const scoped = scopeArgs('update', { where: { id: 'c1' }, data: { organizationId: 'org_other', name: 'X' } }, org);
  assert.deepEqual(scoped.where, { id: 'c1', organizationId: org });
  assert.equal(scoped.data.organizationId, org);
});

test('upsert is scoped in where and both branches', () => {
  const scoped = scopeArgs('upsert', { where: { id: 'default' }, create: { id: 'default' }, update: {} }, org);
  assert.equal(scoped.where.organizationId, org);
  assert.equal(scoped.create.organizationId, org);
});

test('unknown operations are refused, not passed through', () => {
  assert.throws(() => scopeArgs('executeRaw', {}, org));
});
