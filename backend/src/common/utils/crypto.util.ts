import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  scryptSync,
} from 'node:crypto';

const ENCRYPTED_PREFIX = 'ENC:AES256GCM:v1:';

function deriveKey(passphrase: string): Buffer {
  return scryptSync(passphrase, 'ferreteria-arca-cert-salt-v1', 32);
}

function getMasterSecret(): string {
  return (
    process.env.CERT_ENCRYPTION_KEY ||
    process.env.JWT_ACCESS_SECRET ||
    'dev-access-secret-ferreteria-change-in-prod-32'
  );
}

export function encryptSecret(
  plaintext: string,
  secretOverride?: string,
): string {
  const key = deriveKey(secretOverride ?? getMasterSecret());
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();
  return `${ENCRYPTED_PREFIX}${iv.toString('base64')}:${authTag.toString('base64')}:${encrypted.toString('base64')}`;
}

export function decryptSecretIfNeeded(
  content: string,
  secretOverride?: string,
): string {
  const trimmed = content.trim();
  if (!trimmed.startsWith(ENCRYPTED_PREFIX)) {
    return content;
  }

  const parts = trimmed.slice(ENCRYPTED_PREFIX.length).split(':');
  if (parts.length !== 3) {
    throw new Error('Formato de clave privada cifrada inválido.');
  }

  const [ivB64, tagB64, dataB64] = parts;
  const key = deriveKey(secretOverride ?? getMasterSecret());
  const decipher = createDecipheriv(
    'aes-256-gcm',
    key,
    Buffer.from(ivB64, 'base64'),
  );
  decipher.setAuthTag(Buffer.from(tagB64, 'base64'));

  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataB64, 'base64')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}
