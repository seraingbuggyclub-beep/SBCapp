import { randomUUID } from 'crypto';
import { promises as fs } from 'fs';
import path from 'path';

export const ALLOWED_RECEIPT_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

export const MAX_RECEIPT_BYTES = 10 * 1024 * 1024; // 10 Mo

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

const EXT_TO_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  pdf: 'application/pdf',
};

const SAFE_KEY_REGEX = /^\d{4}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp|pdf)$/i;

export function isValidReceiptStorageKey(key: string): boolean {
  return SAFE_KEY_REGEX.test(key);
}

export function getReceiptMimeFromKey(key: string): string {
  const ext = path.extname(key).replace('.', '').toLowerCase();
  return EXT_TO_MIME[ext] || 'application/octet-stream';
}

export function hasValidReceiptMagicBytes(buffer: Buffer, mimeType: string): boolean {
  if (buffer.length < 12) return false;
  if (mimeType === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  }
  if (mimeType === 'image/webp') {
    return (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  if (mimeType === 'application/pdf') {
    return buffer.subarray(0, 4).toString('ascii') === '%PDF';
  }
  return false;
}

function getStorageDriver(): 'local' | 'r2' {
  const raw = (process.env.RECEIPTS_STORAGE_DRIVER || 'local').trim().toLowerCase();
  return raw === 'r2' ? 'r2' : 'local';
}

function getLocalBaseDir(): string {
  const configured = (process.env.RECEIPTS_LOCAL_DIR || '/data/sbc-receipts').trim();
  return path.resolve(configured);
}

function resolveSafeLocalPath(key: string): string {
  if (!isValidReceiptStorageKey(key)) {
    throw new Error('Clé de justificatif invalide.');
  }
  const baseDir = getLocalBaseDir();
  const fullPath = path.resolve(baseDir, key);
  if (!fullPath.startsWith(baseDir + path.sep)) {
    throw new Error('Chemin de justificatif non autorisé.');
  }
  return fullPath;
}

export interface SaveReceiptInput {
  buffer: Buffer;
  mimeType: string;
  year?: number;
}

export interface SavedReceiptResult {
  key: string;
  mimeType: string;
}

export async function saveReceipt(input: SaveReceiptInput): Promise<SavedReceiptResult> {
  if (!ALLOWED_RECEIPT_MIME_TYPES.has(input.mimeType)) {
    throw new Error('Format non supporté. Formats acceptés : JPG, PNG, WebP, PDF.');
  }
  if (input.buffer.length === 0 || input.buffer.length > MAX_RECEIPT_BYTES) {
    throw new Error('Taille invalide (maximum 10 Mo).');
  }
  if (!hasValidReceiptMagicBytes(input.buffer, input.mimeType)) {
    throw new Error('Signature de fichier invalide pour le format annoncé.');
  }

  const year = input.year ?? new Date().getFullYear();
  const ext = MIME_TO_EXT[input.mimeType];
  const key = `${year}/${randomUUID()}.${ext}`;
  const driver = getStorageDriver();

  if (driver === 'r2') {
    throw new Error('Driver Cloudflare R2 non configuré. Utilisez RECEIPTS_STORAGE_DRIVER=local.');
  }

  const targetPath = resolveSafeLocalPath(key);
  await fs.mkdir(path.dirname(targetPath), { recursive: true });
  await fs.writeFile(targetPath, input.buffer);

  return { key, mimeType: input.mimeType };
}

export async function readReceipt(key: string): Promise<{ buffer: Buffer; mimeType: string } | null> {
  if (!isValidReceiptStorageKey(key)) return null;
  const driver = getStorageDriver();

  if (driver === 'r2') {
    throw new Error('Driver Cloudflare R2 non configuré.');
  }

  try {
    const targetPath = resolveSafeLocalPath(key);
    const buffer = await fs.readFile(targetPath);
    return { buffer, mimeType: getReceiptMimeFromKey(key) };
  } catch {
    return null;
  }
}

export async function deleteReceipt(key: string): Promise<void> {
  if (!isValidReceiptStorageKey(key)) return;
  const driver = getStorageDriver();

  if (driver === 'r2') {
    return;
  }

  try {
    const targetPath = resolveSafeLocalPath(key);
    await fs.unlink(targetPath);
  } catch {
    // Fichier déjà absent
  }
}
