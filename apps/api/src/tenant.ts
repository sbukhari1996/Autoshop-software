// Shop isolation. Every query on a shop table is filtered to the signed-in shop, and every write
// stamps the shop, so a route cannot read or change another shop's rows by mistake.
// Only nested writes (a child created inside a parent's data) need the shop set by hand.
import { AsyncLocalStorage } from 'node:async_hooks';
import type { PrismaClient } from '@prisma/client';

const context = new AsyncLocalStorage<{ organizationId: string }>();

export function runForOrganization<T>(organizationId: string, fn: () => T): T {
  return context.run({ organizationId }, fn);
}

// Tables that are not owned by a shop.
const GLOBAL_MODELS = new Set(['User', 'Organization', 'OrganizationMembership']);

const FILTERED_OPS = new Set([
  'findUnique', 'findUniqueOrThrow', 'findFirst', 'findFirstOrThrow', 'findMany',
  'count', 'aggregate', 'groupBy', 'delete', 'deleteMany',
]);
const CHANGED_OPS = new Set(['update', 'updateMany']);

// Pure function so the rules can be tested without a database.
export function scopeArgs(operation: string, args: Record<string, any> | undefined, organizationId: string): Record<string, any> {
  const next: Record<string, any> = { ...(args ?? {}) };
  if (operation === 'create') return { ...next, data: { ...next.data, organizationId } };
  if (operation === 'createMany' || operation === 'createManyAndReturn') {
    const rows = Array.isArray(next.data) ? next.data : [next.data];
    const scoped = rows.map((row: Record<string, unknown>) => ({ ...row, organizationId }));
    return { ...next, data: Array.isArray(next.data) ? scoped : scoped[0] };
  }
  if (operation === 'upsert') {
    return { ...next, where: { ...next.where, organizationId }, create: { ...next.create, organizationId }, update: { ...next.update, organizationId } };
  }
  if (CHANGED_OPS.has(operation)) return { ...next, where: { ...next.where, organizationId }, data: { ...next.data, organizationId } };
  if (FILTERED_OPS.has(operation)) return { ...next, where: { ...next.where, organizationId } };
  throw new Error(`Operation ${operation} is not supported for shop-scoped tables`);
}

// Wraps the Prisma client. Typed as PrismaClient so existing route signatures do not change.
export function createTenantClient(base: PrismaClient): PrismaClient {
  const scoped = base.$extends({
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          if (GLOBAL_MODELS.has(model)) return query(args);
          const current = context.getStore();
          if (!current) throw new Error(`No shop context for ${model}.${operation}`);
          return query(scopeArgs(operation, args, current.organizationId));
        },
      },
    },
  });
  return scoped as unknown as PrismaClient;
}
