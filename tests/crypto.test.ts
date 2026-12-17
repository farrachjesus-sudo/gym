import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, pbkdf2Sync } from 'node:crypto';
import { sha256, pbkdf2, utf8, toHex, hashPassword, verifyPassword } from '../src/domain/crypto';

test('sha256 coincide con node:crypto', () => {
  for (const s of ['', 'abc', 'FARRACH PERFORMANCE', 'x'.repeat(1000), 'ñandú ₡2.000']) {
    assert.equal(toHex(sha256(utf8(s))), createHash('sha256').update(s).digest('hex'));
  }
});

test('pbkdf2 coincide con node:crypto', () => {
  const salt = Buffer.from('a1b2c3d4e5f60718293a4b5c6d7e8f90', 'hex');
  const ours = toHex(pbkdf2(utf8('Entrenamiento2026'), new Uint8Array(salt), 1000));
  const ref = pbkdf2Sync('Entrenamiento2026', salt, 1000, 32, 'sha256').toString('hex');
  assert.equal(ours, ref);
});

test('hash y verificación de contraseña', () => {
  const salt = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
  const stored = hashPassword('Entrenamiento2026', salt, 500);
  assert.ok(verifyPassword('Entrenamiento2026', salt, stored));
  assert.ok(!verifyPassword('entrenamiento2026', salt, stored));
});
