import crypto from 'crypto';

const ALGORITHM = 'aes-256-cbc';
const IV_LENGTH = 16;

function getKey(): Buffer {
  const kmsKey = process.env.KMS_KEY;
  if (!kmsKey) {
    throw new Error('KMS_KEY environment variable is not set');
  }
  // Accept 32-byte hex string (64 chars) or raw 32 bytes
  if (kmsKey.length === 64) {
    return Buffer.from(kmsKey, 'hex');
  }
  if (kmsKey.length === 32) {
    return Buffer.from(kmsKey, 'utf8');
  }
  throw new Error('KMS_KEY must be a 32-byte value (64 hex chars or 32 UTF-8 chars)');
}

export function encrypt(plaintext: string): string {
  const key = getKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  let encrypted = cipher.update(plaintext, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  return `${iv.toString('hex')}:${encrypted}`;
}

export function decrypt(ciphertext: string): string {
  const key = getKey();
  const [ivHex, encrypted] = ciphertext.split(':');
  if (!ivHex || !encrypted) {
    throw new Error('Invalid ciphertext format');
  }
  const iv = Buffer.from(ivHex, 'hex');
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  let decrypted = decipher.update(encrypted, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
}
