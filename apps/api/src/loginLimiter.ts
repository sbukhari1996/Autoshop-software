// In-memory failed-sign-in throttle.
// - One email from one IP: locked after 5 failures (an attacker only locks themselves out).
// - One IP: locked after 30 failures across all emails.
// - One email from any IP: locked after 25 failures (stops slow distributed guessing).
// shortcut: counters reset on server restart, move to the database if that matters.
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES_PER_PAIR = 5;
const MAX_FAILURES_PER_IP = 30;
const MAX_FAILURES_PER_EMAIL = 25;

type Entry = { count: number; resetAt: number };
const failures = new Map<string, Entry>();

const pairKey = (email: string, ip: string) => `pair:${email}|${ip}`;
const ipKey = (ip: string) => `ip:${ip}`;
const emailKey = (email: string) => `email:${email}`;

function current(key: string): Entry | undefined {
  const entry = failures.get(key);
  if (!entry || entry.resetAt <= Date.now()) {
    failures.delete(key);
    return undefined;
  }
  return entry;
}

function count(key: string): number {
  return current(key)?.count ?? 0;
}

export function isLoginBlocked(email: string, ip: string): boolean {
  return count(pairKey(email, ip)) >= MAX_FAILURES_PER_PAIR
    || count(ipKey(ip)) >= MAX_FAILURES_PER_IP
    || count(emailKey(email)) >= MAX_FAILURES_PER_EMAIL;
}

export function recordLoginFailure(email: string, ip: string): void {
  for (const key of [pairKey(email, ip), ipKey(ip), emailKey(email)]) {
    const entry = current(key) ?? { count: 0, resetAt: Date.now() + WINDOW_MS };
    entry.count += 1;
    failures.set(key, entry);
  }
}

export function clearLoginFailures(email: string, ip: string): void {
  failures.delete(pairKey(email, ip));
}

// Drop expired entries periodically so the map cannot grow without bound.
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of failures) if (entry.resetAt <= now) failures.delete(key);
}, WINDOW_MS).unref();
