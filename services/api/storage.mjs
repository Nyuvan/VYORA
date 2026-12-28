import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ALLOWED_PHOTO_EXTENSIONS, ALLOWED_PHOTO_TYPES, PHOTO_MAX_BYTES } from './config.mjs';

export class StorageError extends Error {
  constructor(message, status = 502, code = 'STORAGE_UNAVAILABLE') {
    super(message);
    this.name = 'StorageError';
    this.status = status;
    this.code = code;
  }
}

export function sanitizeFileName(rawName) {
  const base = path.basename(String(rawName || 'photo')).replace(/[\u0000-\u001f\u007f]/g, '').trim();
  const trimmed = base.slice(0, 200);
  return trimmed.length > 0 ? trimmed : 'photo';
}

function sniffImageType(buffer) {
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return 'image/png';
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  if (buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') {
    return 'image/webp';
  }
  return null;
}

export function validatePhotoInput({ mimeType, buffer }) {
  const type = String(mimeType || '').split(';')[0].trim().toLowerCase();
  if (!ALLOWED_PHOTO_TYPES.has(type)) {
    throw new StorageError('Only JPEG, PNG, or WebP images are accepted', 415, 'UNSUPPORTED_MEDIA_TYPE');
  }
  if (!buffer || buffer.length === 0) {
    throw new StorageError('Empty photo upload', 400, 'EMPTY_PHOTO');
  }
  if (buffer.length > PHOTO_MAX_BYTES) {
    throw new StorageError(`Photo exceeds ${PHOTO_MAX_BYTES} byte limit`, 413, 'PHOTO_TOO_LARGE');
  }
  if (sniffImageType(buffer) !== type) {
    throw new StorageError('Photo content does not match declared image type', 415, 'UNSUPPORTED_MEDIA_TYPE');
  }
  return type;
}

function encodeStoragePath(storagePath) {
  return storagePath.split('/').map(encodeURIComponent).join('/');
}

export class SupabaseStorage {
  constructor({ supabaseUrl, serviceRoleKey, bucket }) {
    this.type = 'supabase';
    this.supabaseUrl = supabaseUrl.replace(/\/+$/, '');
    this.serviceRoleKey = serviceRoleKey;
    this.bucket = bucket;
  }

  headers(extra = {}) {
    return {
      apikey: this.serviceRoleKey,
      Authorization: `Bearer ${this.serviceRoleKey}`,
      ...extra
    };
  }

  async upload({ ownerId, observationId, mimeType, buffer }) {
    const ext = ALLOWED_PHOTO_EXTENSIONS[mimeType] || 'bin';
    const storagePath = `${ownerId}/${observationId}/${crypto.randomUUID()}.${ext}`;
    const url = `${this.supabaseUrl}/storage/v1/object/${encodeURIComponent(this.bucket)}/${encodeStoragePath(storagePath)}`;
    let res;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: this.headers({ 'content-type': mimeType, 'x-upsert': 'false' }),
        body: buffer,
        signal: AbortSignal.timeout(15000)
      });
    } catch {
      throw new StorageError('Photo storage service is unavailable');
    }
    if (!res.ok) {
      throw new StorageError(`Photo upload failed (storage status ${res.status})`);
    }
    return { storagePath, storageBucket: this.bucket };
  }

  async createSignedUrl(storagePath, expiresInSeconds = 600) {
    const url = `${this.supabaseUrl}/storage/v1/object/sign/${encodeURIComponent(this.bucket)}/${encodeStoragePath(storagePath)}`;
    let res;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: this.headers({ 'content-type': 'application/json' }),
        body: JSON.stringify({ expiresIn: expiresInSeconds }),
        signal: AbortSignal.timeout(10000)
      });
    } catch {
      throw new StorageError('Photo storage service is unavailable');
    }
    if (!res.ok) {
      throw new StorageError(`Could not sign photo URL (storage status ${res.status})`);
    }
    const payload = await res.json().catch(() => null);
    if (!payload || typeof payload.signedURL !== 'string') {
      throw new StorageError('Photo storage returned an invalid signed URL response');
    }
    const signed = payload.signedURL.startsWith('/') ? payload.signedURL : `/${payload.signedURL}`;
    return `${this.supabaseUrl}/storage/v1${signed}`;
  }

  async remove(storagePath) {
    const url = `${this.supabaseUrl}/storage/v1/object/${encodeURIComponent(this.bucket)}/${encodeStoragePath(storagePath)}`;
    try {
      await fetch(url, { method: 'DELETE', headers: this.headers(), signal: AbortSignal.timeout(5000) });
    } catch {
      // Best-effort cleanup after a failed database write.
    }
  }
}

export class LocalFileStorage {
  constructor({ uploadDir }) {
    this.type = 'local';
    this.uploadDir = uploadDir;
    fs.mkdirSync(uploadDir, { recursive: true });
  }

  async upload({ ownerId, observationId, mimeType, buffer }) {
    const ext = ALLOWED_PHOTO_EXTENSIONS[mimeType] || 'bin';
    const storagePath = `${ownerId}/${observationId}/${crypto.randomUUID()}.${ext}`;
    const target = this.resolveLocalPath(storagePath);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, buffer);
    return { storagePath, storageBucket: 'local' };
  }

  async createSignedUrl() {
    return null;
  }

  resolveLocalPath(storagePath) {
    const root = path.resolve(this.uploadDir);
    const resolved = path.resolve(root, storagePath);
    if (resolved !== root && !resolved.startsWith(`${root}${path.sep}`)) {
      throw new StorageError('Invalid storage path', 400, 'INVALID_STORAGE_PATH');
    }
    return resolved;
  }

  read(storagePath) {
    const target = this.resolveLocalPath(storagePath);
    if (!fs.existsSync(target)) {
      throw new StorageError('Photo file not found', 404, 'PHOTO_NOT_FOUND');
    }
    return fs.readFileSync(target);
  }

  async remove(storagePath) {
    try {
      fs.rmSync(this.resolveLocalPath(storagePath), { force: true });
    } catch {
      // Best-effort cleanup after a failed database write.
    }
  }
}
