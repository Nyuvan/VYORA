import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export class ConfigError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ConfigError';
    this.status = 503;
    this.code = 'CONFIGURATION_ERROR';
  }
}

export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
export const ALLOWED_PHOTO_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
export const ALLOWED_PHOTO_EXTENSIONS = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

export function resolveConfig(env = process.env) {
  const production = env.NODE_ENV === 'production';
  const authMode = env.VYORA_AUTH_MODE || (production ? '' : 'dev');
  const supabaseUrl = (env.SUPABASE_URL || '').replace(/\/+$/, '');
  const supabaseAnonKey = env.SUPABASE_ANON_KEY || '';
  const supabaseSecretKey = env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY || '';
  const databaseUrl = env.DATABASE_URL || '';
  const storageBucket = env.SUPABASE_STORAGE_BUCKET || 'field-photos';

  if (authMode && !['dev', 'supabase'].includes(authMode)) {
    throw new ConfigError(`Unsupported VYORA_AUTH_MODE "${authMode}". Use "dev" or "supabase".`);
  }

  if (production) {
    const missing = [];
    if (!databaseUrl) missing.push('DATABASE_URL');
    if (authMode !== 'supabase') missing.push('VYORA_AUTH_MODE=supabase');
    if (!supabaseUrl) missing.push('SUPABASE_URL');
    if (!supabaseAnonKey) missing.push('SUPABASE_ANON_KEY');
    if (!supabaseSecretKey) missing.push('SUPABASE_SECRET_KEY');
    if (missing.length > 0) {
      throw new ConfigError(`Production configuration is incomplete. Set: ${missing.join(', ')}`);
    }
  }

  if (authMode === 'supabase' && (!supabaseUrl || !supabaseAnonKey)) {
    throw new ConfigError('Supabase auth requires SUPABASE_URL and SUPABASE_ANON_KEY');
  }

  const storePath = env.VYORA_STORE_PATH || path.join(__dirname, 'data', 'vyora-store.json');
  const uploadDir = env.VYORA_UPLOAD_DIR || path.join(path.dirname(storePath), 'uploads');
  const useSupabaseStorage = Boolean(supabaseUrl && supabaseSecretKey);
  const corsOrigins = (env.VYORA_CORS_ORIGINS || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  return {
    production,
    port: Number(env.PORT || 8787),
    host: env.HOST || '127.0.0.1',
    databaseUrl,
    storePath,
    uploadDir,
    authMode,
    devUserId: env.VYORA_DEV_USER_ID || 'local-demo-user',
    supabaseUrl,
    supabaseAnonKey,
    supabaseSecretKey,
    storageBucket,
    storageMode: useSupabaseStorage ? 'supabase' : 'local',
    corsOrigins
  };
}
