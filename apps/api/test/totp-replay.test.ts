import assert from 'node:assert/strict';
import test from 'node:test';
import { _codeAt, matchTotp, newTotpSecret } from '../src/totp.js';

test('matchTotp accepts the current and adjacent steps, rejects other codes', () => {
  const secret = newTotpSecret();
  const now = Date.now();
  const counter = Math.floor(now / 30000);
  assert.equal(matchTotp(secret, _codeAt(secret, counter), now), counter);
  assert.equal(matchTotp(secret, _codeAt(secret, counter - 1), now), counter - 1);
  assert.equal(matchTotp(secret, _codeAt(secret, counter - 5), now), null);
  assert.equal(matchTotp(secret, 'abcdef', now), null);
});
