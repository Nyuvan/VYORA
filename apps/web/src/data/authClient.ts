export interface SupabaseAuthConfig {
  url: string;
  anonKey: string;
  configured: boolean;
}

export interface AuthUser {
  id: string;
  email?: string;
}

export interface AuthSession {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  user: AuthUser;
}

export interface AuthSignUpResult {
  session: AuthSession | null;
  needsEmailConfirmation: boolean;
  user: AuthUser;
}

export interface AuthStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export class SupabaseAuthError extends Error {
  status: number;
  code: string;

  constructor(message: string, status = 401, code = 'AUTH_REQUIRED') {
    super(message);
    this.name = 'SupabaseAuthError';
    this.status = status;
    this.code = code;
  }
}

const SESSION_KEY = 'vyora.supabase_session';

function envFlag(name: string): string {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  return env?.[name] || '';
}

export function isProductionBuild(): boolean {
  const env = (import.meta as unknown as { env?: { PROD?: boolean } }).env;
  return Boolean(env?.PROD);
}

export function getSupabaseAuthConfig(): SupabaseAuthConfig {
  const url = envFlag('VITE_SUPABASE_URL').replace(/\/+$/, '');
  const anonKey = envFlag('VITE_SUPABASE_ANON_KEY');
  return { url, anonKey, configured: Boolean(url && anonKey) };
}

function defaultStorage(): AuthStorage {
  try {
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
  } catch {
    // Fall through to an in-memory store when browser storage is blocked.
  }
  const memory = new Map<string, string>();
  return {
    getItem: (key) => memory.get(key) ?? null,
    setItem: (key, value) => {
      memory.set(key, value);
    },
    removeItem: (key) => {
      memory.delete(key);
    }
  };
}

function isAuthSession(value: unknown): value is AuthSession {
  if (!value || typeof value !== 'object') return false;
  const s = value as Record<string, unknown>;
  return (
    typeof s.accessToken === 'string' &&
    s.accessToken.length > 0 &&
    typeof s.refreshToken === 'string' &&
    s.refreshToken.length > 0 &&
    typeof s.expiresAt === 'number' &&
    typeof s.user === 'object' &&
    s.user !== null &&
    typeof (s.user as Record<string, unknown>).id === 'string'
  );
}

function userFromPayload(raw: Record<string, unknown> | undefined | null): AuthUser | null {
  if (!raw || typeof raw.id !== 'string' || raw.id.length === 0) return null;
  return { id: raw.id, email: typeof raw.email === 'string' ? raw.email : undefined };
}

export class SupabaseAuthClient {
  readonly config: SupabaseAuthConfig;
  private storage: AuthStorage;
  private fetchImpl: typeof fetch;
  private now: () => number;
  private session: AuthSession | null = null;
  private listeners = new Set<(session: AuthSession | null) => void>();
  private recoveryPending = false;

  constructor(
    config: SupabaseAuthConfig,
    options: { storage?: AuthStorage; fetchImpl?: typeof fetch; now?: () => number } = {}
  ) {
    this.config = config;
    this.storage = options.storage || defaultStorage();
    // Wrap so `this` is not bound to the client instance (browsers reject unbound fetch calls).
    this.fetchImpl = options.fetchImpl || ((input, init) => fetch(input, init));
    this.now = options.now || (() => Date.now());
  }

  private emit(): void {
    for (const listener of this.listeners) listener(this.session);
  }

  subscribe(listener: (session: AuthSession | null) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getSession(): AuthSession | null {
    return this.session;
  }

  isRecoveryMode(): boolean {
    return this.recoveryPending;
  }

  private persist(session: AuthSession | null): void {
    this.session = session;
    try {
      if (session) this.storage.setItem(SESSION_KEY, JSON.stringify(session));
      else this.storage.removeItem(SESSION_KEY);
    } catch {
      // Storage may be unavailable in private browsing; the in-memory session still works.
    }
    this.emit();
  }

  clearSession(): void {
    this.recoveryPending = false;
    this.persist(null);
  }

  private authErrorFromBody(
    status: number,
    body: Record<string, unknown> | null,
    fallback: string
  ): SupabaseAuthError {
    const rawMessage = String(
      body?.error_description || body?.msg || body?.message || body?.error || fallback
    );
    const rawCode = String(body?.error_code || body?.error || body?.code || '');
    const lower = `${rawCode} ${rawMessage}`.toLowerCase();
    if (lower.includes('invalid login credentials') || (lower.includes('invalid_grant') && lower.includes('credential'))) {
      return new SupabaseAuthError('Incorrect email or password.', 401, 'INVALID_CREDENTIALS');
    }
    if (lower.includes('email not confirmed') || lower.includes('email_not_confirmed')) {
      return new SupabaseAuthError(
        'Your email address is not confirmed yet. Confirm it from the email we sent, or resend the confirmation email.',
        401,
        'EMAIL_NOT_CONFIRMED'
      );
    }
    if (
      lower.includes('user already registered') ||
      lower.includes('already been registered') ||
      lower.includes('user_already_exists') ||
      lower.includes('email_exists')
    ) {
      return new SupabaseAuthError(
        'An account with this email already exists. Sign in instead, or reset the password if you forgot it.',
        409,
        'ACCOUNT_EXISTS'
      );
    }
    if (lower.includes('weak_password') || lower.includes('weak password') || lower.includes('password should be at least')) {
      return new SupabaseAuthError('Choose a stronger password (at least 6 characters).', 400, 'WEAK_PASSWORD');
    }
    if (
      lower.includes('email_address_invalid') ||
      lower.includes('unable to validate email') ||
      lower.includes('invalid email')
    ) {
      return new SupabaseAuthError('Enter a valid email address.', 400, 'INVALID_EMAIL');
    }
    if (
      lower.includes('over_email_send_rate_limit') ||
      lower.includes('rate limit') ||
      lower.includes('too many requests') ||
      status === 429
    ) {
      return new SupabaseAuthError('Too many attempts. Wait a moment and try again.', 429, 'RATE_LIMITED');
    }
    if (lower.includes('signup_disabled') || lower.includes('signups not allowed')) {
      return new SupabaseAuthError('New account registration is disabled for this service.', 403, 'SIGNUP_DISABLED');
    }
    if (
      lower.includes('otp_expired') ||
      lower.includes('expired') ||
      lower.includes('invalid or has expired') ||
      lower.includes('invalid token')
    ) {
      return new SupabaseAuthError('This email link is invalid or has expired. Request a new one.', 410, 'EXPIRED_LINK');
    }
    if (lower.includes('same_password') || lower.includes('should be different from the old password')) {
      return new SupabaseAuthError('Choose a password different from your previous password.', 400, 'SAME_PASSWORD');
    }
    if (status >= 500) {
      return new SupabaseAuthError('Supabase Auth is temporarily unavailable. Try again shortly.', 503, 'AUTH_UNAVAILABLE');
    }
    return new SupabaseAuthError(rawMessage || fallback, status, 'AUTH_FAILED');
  }

  private buildSession(payload: Record<string, unknown>): AuthSession | null {
    const user = userFromPayload(payload.user as Record<string, unknown> | undefined);
    if (typeof payload.access_token !== 'string' || typeof payload.refresh_token !== 'string' || !user) {
      return null;
    }
    const expiresAt = Number(payload.expires_at)
      ? Number(payload.expires_at) * 1000
      : this.now() + Number(payload.expires_in || 3600) * 1000;
    return {
      accessToken: payload.access_token,
      refreshToken: payload.refresh_token,
      expiresAt,
      user
    };
  }

  private async postToken(grantType: string, body: Record<string, string>): Promise<AuthSession> {
    let res: Response;
    try {
      res = await this.fetchImpl(`${this.config.url}/auth/v1/token?grant_type=${grantType}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', apikey: this.config.anonKey },
        body: JSON.stringify(body)
      });
    } catch {
      throw new SupabaseAuthError(
        'Could not reach Supabase Auth. Check your network connection and VITE_SUPABASE_URL.',
        0,
        'AUTH_NETWORK_ERROR'
      );
    }
    const payload = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (!res.ok) throw this.authErrorFromBody(res.status, payload, `Authentication failed (${res.status})`);
    const session = payload ? this.buildSession(payload) : null;
    if (!session) {
      throw new SupabaseAuthError('Supabase Auth returned an invalid session response.', 502, 'AUTH_INVALID_RESPONSE');
    }
    return session;
  }

  private async requestUser(accessToken: string): Promise<AuthUser> {
    let res: Response;
    try {
      res = await this.fetchImpl(`${this.config.url}/auth/v1/user`, {
        headers: { apikey: this.config.anonKey, Authorization: `Bearer ${accessToken}` }
      });
    } catch {
      throw new SupabaseAuthError(
        'Could not reach Supabase Auth. Check your network connection and try again.',
        0,
        'AUTH_NETWORK_ERROR'
      );
    }
    const payload = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (!res.ok) throw this.authErrorFromBody(res.status, payload, 'Could not verify your session.');
    const user = userFromPayload(payload);
    if (!user) throw new SupabaseAuthError('Supabase Auth returned an invalid user response.', 502, 'AUTH_INVALID_RESPONSE');
    return user;
  }

  async signIn(email: string, password: string): Promise<AuthSession> {
    const session = await this.postToken('password', { email: email.trim(), password });
    this.recoveryPending = false;
    this.persist(session);
    return session;
  }

  async signUp(email: string, password: string, redirectTo?: string): Promise<AuthSignUpResult> {
    let res: Response;
    try {
      res = await this.fetchImpl(`${this.config.url}/auth/v1/signup`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', apikey: this.config.anonKey },
        body: JSON.stringify({
          email: email.trim(),
          password,
          ...(redirectTo ? { options: { emailRedirectTo: redirectTo } } : {})
        })
      });
    } catch {
      throw new SupabaseAuthError(
        'Could not reach Supabase Auth. Check your network connection and try again.',
        0,
        'AUTH_NETWORK_ERROR'
      );
    }
    const payload = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (!res.ok) throw this.authErrorFromBody(res.status, payload, `Could not create account (${res.status})`);

    const session = payload ? this.buildSession(payload) : null;
    if (session) {
      this.recoveryPending = false;
      this.persist(session);
      return { session, needsEmailConfirmation: false, user: session.user };
    }
    const rawUser = (payload?.user ?? payload) as Record<string, unknown> | null | undefined;
    const user = userFromPayload(rawUser);
    if (user) {
      return { session: null, needsEmailConfirmation: true, user };
    }
    const msg = String(payload?.msg || payload?.message || payload?.error_description || '');
    if (msg) {
      throw this.authErrorFromBody(400, payload, 'Could not create account.');
    }
    throw new SupabaseAuthError('Supabase Auth returned an invalid sign-up response.', 502, 'AUTH_INVALID_RESPONSE');
  }

  async resendConfirmation(email: string, redirectTo?: string): Promise<void> {
    const query = redirectTo ? `?redirect_to=${encodeURIComponent(redirectTo)}` : '';
    let res: Response;
    try {
      res = await this.fetchImpl(`${this.config.url}/auth/v1/resend${query}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', apikey: this.config.anonKey },
        body: JSON.stringify({ type: 'signup', email: email.trim() })
      });
    } catch {
      throw new SupabaseAuthError(
        'Could not reach Supabase Auth. Check your network connection and try again.',
        0,
        'AUTH_NETWORK_ERROR'
      );
    }
    if (!res.ok) {
      const payload = (await res.json().catch(() => null)) as Record<string, unknown> | null;
      throw this.authErrorFromBody(res.status, payload, 'Could not resend the confirmation email.');
    }
  }

  async requestPasswordReset(email: string, redirectTo?: string): Promise<void> {
    const query = redirectTo ? `?redirect_to=${encodeURIComponent(redirectTo)}` : '';
    let res: Response;
    try {
      res = await this.fetchImpl(`${this.config.url}/auth/v1/recover${query}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', apikey: this.config.anonKey },
        body: JSON.stringify({ email: email.trim() })
      });
    } catch {
      throw new SupabaseAuthError(
        'Could not reach Supabase Auth. Check your network connection and try again.',
        0,
        'AUTH_NETWORK_ERROR'
      );
    }
    if (!res.ok) {
      const payload = (await res.json().catch(() => null)) as Record<string, unknown> | null;
      throw this.authErrorFromBody(res.status, payload, 'Could not send the password reset email.');
    }
  }

  async updatePassword(newPassword: string): Promise<AuthUser> {
    const token = await this.getAccessToken();
    if (!token) {
      throw new SupabaseAuthError('Your reset session has expired. Request a new password reset email.', 401, 'SESSION_EXPIRED');
    }
    let res: Response;
    try {
      res = await this.fetchImpl(`${this.config.url}/auth/v1/user`, {
        method: 'PUT',
        headers: {
          'content-type': 'application/json',
          apikey: this.config.anonKey,
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ password: newPassword })
      });
    } catch {
      throw new SupabaseAuthError(
        'Could not reach Supabase Auth. Check your network connection and try again.',
        0,
        'AUTH_NETWORK_ERROR'
      );
    }
    const payload = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (!res.ok) {
      if (res.status === 401) this.clearSession();
      throw this.authErrorFromBody(res.status, payload, 'Could not update the password.');
    }
    const user = userFromPayload(payload) || this.session?.user;
    if (user && this.session) {
      this.recoveryPending = false;
      this.persist({ ...this.session, user });
    } else {
      this.recoveryPending = false;
    }
    return user || { id: '' };
  }

  async refresh(): Promise<AuthSession> {
    if (!this.session?.refreshToken) {
      throw new SupabaseAuthError('No active session to refresh.', 401, 'SESSION_EXPIRED');
    }
    try {
      const refreshed = await this.postToken('refresh_token', { refresh_token: this.session.refreshToken });
      this.persist(refreshed);
      return refreshed;
    } catch (err) {
      if (err instanceof SupabaseAuthError && (err.status === 400 || err.status === 401)) {
        this.clearSession();
        throw new SupabaseAuthError('Your session expired. Sign in again.', 401, 'SESSION_EXPIRED');
      }
      throw err;
    }
  }

  private loadStored(): AuthSession | null {
    try {
      const raw = this.storage.getItem(SESSION_KEY);
      if (!raw) return null;
      const parsed: unknown = JSON.parse(raw);
      return isAuthSession(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }

  private cleanAuthUrl(): void {
    if (typeof window === 'undefined' || !window.history) return;
    const url = new URL(window.location.href);
    for (const key of [
      'access_token', 'refresh_token', 'expires_in', 'expires_at', 'token_type', 'type',
      'code', 'token_hash', 'error', 'error_code', 'error_description'
    ]) {
      url.searchParams.delete(key);
    }
    const next = `${url.pathname}${url.search}${url.hash.startsWith('#') && /access_token|refresh_token|error=/.test(url.hash) ? '' : url.hash}`;
    window.history.replaceState({}, typeof document !== 'undefined' ? document.title : '', next);
  }

  private async consumeAuthCallback(): Promise<AuthSession | null> {
    if (typeof window === 'undefined') return null;
    const url = new URL(window.location.href);
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const error = hash.get('error') || url.searchParams.get('error');
    if (error) {
      const description = hash.get('error_description') || url.searchParams.get('error_description');
      const code = hash.get('error_code') || url.searchParams.get('error_code') || '';
      this.cleanAuthUrl();
      throw this.authErrorFromBody(400, { error, error_description: description, error_code: code }, 'Sign-in link failed.');
    }

    const accessToken = hash.get('access_token') || url.searchParams.get('access_token');
    const refreshToken = hash.get('refresh_token') || url.searchParams.get('refresh_token');
    if (accessToken && refreshToken) {
      const type = hash.get('type') || url.searchParams.get('type') || '';
      const user = await this.requestUser(accessToken);
      const expiresIn = Number(hash.get('expires_in') || url.searchParams.get('expires_in') || 3600);
      const expiresAt = Number(hash.get('expires_at') || url.searchParams.get('expires_at'))
        ? Number(hash.get('expires_at') || url.searchParams.get('expires_at')) * 1000
        : this.now() + expiresIn * 1000;
      const session: AuthSession = { accessToken, refreshToken, expiresAt, user };
      this.recoveryPending = type === 'recovery';
      this.persist(session);
      this.cleanAuthUrl();
      return session;
    }

    const code = url.searchParams.get('code');
    if (code) {
      let res: Response;
      try {
        res = await this.fetchImpl(`${this.config.url}/auth/v1/token?grant_type=pkce`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', apikey: this.config.anonKey },
          body: JSON.stringify({ auth_code: code })
        });
      } catch {
        throw new SupabaseAuthError(
          'Could not reach Supabase Auth. Check your network connection and try again.',
          0,
          'AUTH_NETWORK_ERROR'
        );
      }
      const payload = (await res.json().catch(() => null)) as Record<string, unknown> | null;
      if (!res.ok) throw this.authErrorFromBody(res.status, payload, 'Could not complete sign-in.');
      const session = payload ? this.buildSession(payload) : null;
      if (!session) throw new SupabaseAuthError('Supabase Auth returned an invalid session response.', 502, 'AUTH_INVALID_RESPONSE');
      this.recoveryPending = url.searchParams.get('type') === 'recovery';
      this.persist(session);
      this.cleanAuthUrl();
      return session;
    }

    const tokenHash = url.searchParams.get('token_hash');
    const type = url.searchParams.get('type');
    if (tokenHash && type) {
      let res: Response;
      try {
        res = await this.fetchImpl(`${this.config.url}/auth/v1/verify`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', apikey: this.config.anonKey },
          body: JSON.stringify({ token_hash: tokenHash, type })
        });
      } catch {
        throw new SupabaseAuthError(
          'Could not reach Supabase Auth. Check your network connection and try again.',
          0,
          'AUTH_NETWORK_ERROR'
        );
      }
      const payload = (await res.json().catch(() => null)) as Record<string, unknown> | null;
      if (!res.ok) throw this.authErrorFromBody(res.status, payload, 'Could not verify the email link.');
      const session = payload ? this.buildSession(payload) : null;
      if (!session) throw new SupabaseAuthError('Supabase Auth returned an invalid session response.', 502, 'AUTH_INVALID_RESPONSE');
      this.recoveryPending = type === 'recovery';
      this.persist(session);
      this.cleanAuthUrl();
      return session;
    }
    return null;
  }

  async restoreSession(): Promise<AuthSession | null> {
    this.recoveryPending = false;
    const callbackSession = await this.consumeAuthCallback();
    if (callbackSession) return callbackSession;

    const stored = this.loadStored();
    if (!stored) return null;
    this.session = stored;
    if (stored.expiresAt - 30_000 <= this.now()) {
      try {
        return await this.refresh();
      } catch {
        return null;
      }
    }
    try {
      const res = await this.fetchImpl(`${this.config.url}/auth/v1/user`, {
        headers: { apikey: this.config.anonKey, Authorization: `Bearer ${stored.accessToken}` }
      });
      if (res.status === 401 || res.status === 403) {
        try {
          return await this.refresh();
        } catch {
          return null;
        }
      }
      if (res.ok) {
        const user = (await res.json().catch(() => null)) as Record<string, unknown> | null;
        if (user && typeof user.id === 'string') {
          const updated: AuthSession = {
            ...stored,
            user: { id: user.id, email: typeof user.email === 'string' ? user.email : stored.user.email }
          };
          this.persist(updated);
          return updated;
        }
      }
    } catch {
      // Network hiccup: keep the stored session so the API can report connectivity errors.
    }
    this.persist(stored);
    return stored;
  }

  async getAccessToken(): Promise<string | null> {
    if (!this.session) return null;
    if (this.session.expiresAt - 60_000 <= this.now()) {
      const refreshed = await this.refresh();
      return refreshed.accessToken;
    }
    return this.session.accessToken;
  }

  async signOut(): Promise<void> {
    const token = this.session?.accessToken;
    try {
      if (token) {
        await this.fetchImpl(`${this.config.url}/auth/v1/logout`, {
          method: 'POST',
          headers: { apikey: this.config.anonKey, Authorization: `Bearer ${token}` }
        });
      }
    } catch {
      // Local sign-out still proceeds when the auth service is unreachable.
    } finally {
      this.clearSession();
    }
  }
}
