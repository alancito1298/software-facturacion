import { describe, expect, it } from 'vitest';
import { decryptSecretIfNeeded, encryptSecret } from './crypto.util.js';

describe('crypto.util (AES-256-GCM)', () => {
  const secret = 'test-master-key-32-chars-minimum!';

  it('cifra y descifra correctamente una clave privada PEM', () => {
    const pem = '-----BEGIN PRIVATE KEY-----\nMIIEvQIBADANBgkq\n-----END PRIVATE KEY-----';
    const encrypted = encryptSecret(pem, secret);

    expect(encrypted.startsWith('ENC:AES256GCM:v1:')).toBe(true);
    expect(encrypted).not.toContain('BEGIN PRIVATE KEY');
    expect(decryptSecretIfNeeded(encrypted, secret)).toBe(pem);
  });

  it('mantiene compatibilidad si el archivo aún está en texto plano PEM', () => {
    const plain = '-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----';
    expect(decryptSecretIfNeeded(plain, secret)).toBe(plain);
  });

  it('falla al descifrar con una clave maestra incorrecta', () => {
    const encrypted = encryptSecret('secret-key-data', secret);
    expect(() => decryptSecretIfNeeded(encrypted, 'otra-clave-erronea')).toThrow();
  });
});
