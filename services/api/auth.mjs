export class AuthError extends Error {
  constructor(message, status = 401, code = 'UNAUTHORIZED') {
    super(message);
    this.name = 'AuthError';
    this.status = status;
    this.code = code;
  }
}

export function createDevAuthenticator(devUserId = 'local-demo-user') {
  return async () => devUserId;
}

export function createSupabaseAuthenticator({ supabaseUrl, supabaseAnonKey }) {
  if (!supabaseUrl || !supabaseAnonKey) {
    throw new AuthError('Supabase authentication is not configured', 503, 'AUTH_NOT_CONFIGURED');
  }
  const baseUrl = supabaseUrl.replace(/\/+$/, '');
  const userEndpoint = `${baseUrl}/auth/v1/user`;

  return async function authenticate(req) {
    const header = req.headers.authorization || '';
    const match = /^Bearer\s+(\S+)$/i.exec(header);
    if (!match) {
      throw new AuthError('Missing or malformed bearer token', 401, 'AUTH_REQUIRED');
    }
    let res;
    try {
      res = await fetch(userEndpoint, {
        headers: { apikey: supabaseAnonKey, Authorization: `Bearer ${match[1]}` },
        signal: AbortSignal.timeout(8000)
      });
    } catch {
      throw new AuthError('Supabase Auth is unavailable', 503, 'AUTH_UNAVAILABLE');
    }
    if (res.status === 401 || res.status === 403) {
      throw new AuthError('Invalid or expired session token', 401, 'INVALID_TOKEN');
    }
    if (!res.ok) {
      throw new AuthError('Supabase Auth is unavailable', 503, 'AUTH_UNAVAILABLE');
    }
    let user;
    try {
      user = await res.json();
    } catch {
      throw new AuthError('Supabase Auth returned an invalid response', 503, 'AUTH_UNAVAILABLE');
    }
    if (!user || typeof user.id !== 'string' || user.id.length === 0) {
      throw new AuthError('Invalid or expired session token', 401, 'INVALID_TOKEN');
    }
    return user.id;
  };
}

/**
 * Resolve auth from the current process env. Production always requires Supabase auth;
 * development defaults to an env-derived user id and never reads identity from the request.
 */
export async function authenticateWithEnv(env, req) {
  const production = env.NODE_ENV === 'production';
  const mode = env.VYORA_AUTH_MODE || (production ? '' : 'dev');
  if (production && mode !== 'supabase') {
    throw new AuthError('Supabase authentication is required in production', 503, 'AUTH_NOT_CONFIGURED');
  }
  if (mode === 'supabase') {
    const authenticate = createSupabaseAuthenticator({
      supabaseUrl: env.SUPABASE_URL || '',
      supabaseAnonKey: env.SUPABASE_ANON_KEY || ''
    });
    return authenticate(req);
  }
  return env.VYORA_DEV_USER_ID || 'local-demo-user';
}
