// Section access: each module is None, Read or Write per user. Role gives the default; a user's
// permissions override it per module. The owner always has Write everywhere.

export const MODULES = [
  { key: 'dashboard', label: 'Dashboard' },
  { key: 'customers', label: 'Customers and vehicles' },
  { key: 'claims', label: 'Claims' },
  { key: 'jobs', label: 'Jobs' },
  { key: 'parts', label: 'Parts Arrivals' },
  { key: 'estimates', label: 'Estimates' },
  { key: 'documents', label: 'Documents and repair authorizations' },
  { key: 'invoices', label: 'Invoices' },
  { key: 'receipts', label: 'Towing, Storage and Saved Receipts' },
  { key: 'rentals', label: 'Car Rental' },
  { key: 'mv104', label: 'MV-104' },
  { key: 'bookkeeping', label: 'Bookkeeping (ledger)' },
  { key: 'payroll', label: 'Payroll and employees' },
  { key: 'reports', label: 'Reports' },
  { key: 'team', label: 'Team access' },
] as const;

export type Module = (typeof MODULES)[number]['key'];
export type Level = 'none' | 'read' | 'write';
const levels: Level[] = ['none', 'read', 'write'];

const W: Level = 'write';
const R: Level = 'read';
const allWrite = Object.fromEntries(MODULES.map((m) => [m.key, W])) as Record<Module, Level>;

const roleDefaults: Record<string, Partial<Record<Module, Level>>> = {
  owner: allWrite,
  admin: allWrite,
  manager: { dashboard: W, customers: W, claims: W, jobs: W, parts: W, estimates: W, documents: W, invoices: W, receipts: W, rentals: W, mv104: W, bookkeeping: R, reports: R },
  technician: { dashboard: W, customers: W, claims: W, jobs: W, estimates: W, documents: W, mv104: W, parts: R },
  parts_clerk: { dashboard: R, customers: R, jobs: R, parts: W },
  viewer: { dashboard: R, customers: R, claims: R, jobs: R, parts: R, estimates: R, documents: R, invoices: R, receipts: R, rentals: R, mv104: R, reports: R },
};

// Maps an API path (relative to /api) to the module that guards it. Unknown paths need owner or admin.
const pathModules: Record<string, Module | null> = {
  dashboard: 'dashboard', todos: 'dashboard', search: 'dashboard', notes: 'dashboard',
  customers: 'customers', vehicles: 'customers', vin: 'customers',
  claims: 'claims', jobs: 'jobs', inspections: 'jobs', expenses: 'jobs',
  parts: 'parts', estimates: 'estimates', documents: 'documents', documenso: 'documents', 'repair-authorizations': 'documents',
  invoices: 'invoices', receipts: 'receipts', rentals: 'rentals', 'rental-agreements': 'rentals', 'rental-cars': 'rentals',
  'mv104-forms': 'mv104', mv104: 'mv104',
  employees: 'payroll', payroll: 'payroll',
  entries: 'bookkeeping', 'bank-import': 'bookkeeping', 'bank-balance': 'bookkeeping', statements: 'bookkeeping', transactions: 'bookkeeping', reconciliation: 'bookkeeping', 'tax-settings': 'bookkeeping', 'tax-packet': 'bookkeeping', recurring: 'bookkeeping',
  reports: 'reports', summary: 'reports', forecast: 'reports',
  admin: 'team',
  // Sign-in and the signed-in user's own profile; any member may use these.
  auth: null, session: null, login: null, register: null, 'change-password': null, '2fa': null, organizations: null, health: null,
};

export const NO_ACCESS = 'You have no access to this section.';
export const READ_ONLY = 'You have read-only access to this section.';

export function moduleFor(path: string): Module | null {
  const parts = path.split('/').filter(Boolean);
  const first = parts[0] === 'finance' ? parts[1] : parts[0];
  if (!first) return null;
  return first in pathModules ? pathModules[first] : 'team';
}

export function levelFor(role: string, permissions: unknown, module: Module): Level {
  if (role === 'owner') return W;
  const override = permissions && typeof permissions === 'object' ? (permissions as Record<string, unknown>)[module] : undefined;
  if (typeof override === 'string' && levels.includes(override as Level)) return override as Level;
  return roleDefaults[role]?.[module] ?? 'none';
}

export function accessMap(role: string, permissions: unknown): Record<Module, Level> {
  return Object.fromEntries(MODULES.map((m) => [m.key, levelFor(role, permissions, m.key)])) as Record<Module, Level>;
}

// Returns the message to send when the request is refused, or null when it is allowed.
export function accessError(method: string, path: string, role: string, permissions: unknown): string | null {
  const module = moduleFor(path);
  if (!module) return null;
  const level = levelFor(role, permissions, module);
  if (method === 'GET') return level === 'none' ? NO_ACCESS : null;
  if (level === 'write') return null;
  return level === 'read' ? READ_ONLY : NO_ACCESS;
}

export function validPermissions(value: unknown): Partial<Record<Module, Level>> | null {
  if (value === null) return null;
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('permissions must be an object or null');
  const keys = new Set<string>(MODULES.map((m) => m.key));
  const result: Partial<Record<Module, Level>> = {};
  for (const [key, level] of Object.entries(value)) {
    if (!keys.has(key)) throw new Error(`unknown section: ${key}`);
    if (!levels.includes(level as Level)) throw new Error(`access for ${key} must be none, read or write`);
    result[key as Module] = level as Level;
  }
  return result;
}
