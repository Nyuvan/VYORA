import test from 'node:test';
import assert from 'node:assert/strict';
import { SupabaseAuthClient, SupabaseAuthError } from '../src/data/authClient.ts';

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => map.set(key, value),
    removeItem: (key) => map.delete(key)
  };
}

const config = { url: 'http://auth.test', anonKey: 'anon', configured: true };

function jsonResponse(status, body) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

test('sign in stores session and attaches bearer token', async () => {
  const calls = [];
  const auth = new SupabaseAuthClient(config, {
    storage: memoryStorage(),
    fetchImpl: async (url, init) => {
      calls.push({ url, init });
      return jsonResponse(200, {
        access_token: 'access-1',
        refresh_token: 'refresh-1',
        expires_in: 3600,
        user: { id: 'user-1', email: 'farmer@example.test' }
      });
    }
  });
  const session = await auth.signIn('farmer@example.test', 'secret');
  assert.equal(session.accessToken, 'access-1');
  assert.equal(session.user.id, 'user-1');
  assert.equal(auth.getSession().user.email, 'farmer@example.test');
  assert.equal(await auth.getAccessToken(), 'access-1');
  assert.equal(calls[0].url, 'http://auth.test/auth/v1/token?grant_type=password');
  assert.equal(calls[0].init.headers.apikey, 'anon');
});

test('invalid credentials map to a clear INVALID_CREDENTIALS error', async () => {
  const auth = new SupabaseAuthClient(config, {
    storage: memoryStorage(),
    fetchImpl: async () =>
      jsonResponse(400, { error: 'invalid_grant', error_description: 'Invalid login credentials' })
  });
  await assert.rejects(
    () => auth.signIn('farmer@example.test', 'wrong'),
    (err) => {
      assert.ok(err instanceof SupabaseAuthError);
      assert.equal(err.code, 'INVALID_CREDENTIALS');
      assert.equal(err.status, 401);
      return true;
    }
  );
});

test('network failure maps to AUTH_NETWORK_ERROR', async () => {
  const auth = new SupabaseAuthClient(config, {
    storage: memoryStorage(),
    fetchImpl: async () => {
      throw new Error('ECONNREFUSED');
    }
  });
  await assert.rejects(
    () => auth.signIn('farmer@example.test', 'secret'),
    (err) => err instanceof SupabaseAuthError && err.code === 'AUTH_NETWORK_ERROR'
  );
});

test('expired session refreshes and restore verifies with /auth/v1/user', async () => {
  const storage = memoryStorage();
  storage.setItem(
    'vyora.supabase_session',
    JSON.stringify({
      accessToken: 'expired',
      refreshToken: 'refresh-old',
      expiresAt: Date.now() - 1000,
      user: { id: 'user-1', email: 'farmer@example.test' }
    })
  );
  const calls = [];
  let clock = Date.now();
  const auth = new SupabaseAuthClient(config, {
    storage,
    now: () => clock,
    fetchImpl: async (url, init) => {
      calls.push({ url, init });
      if (url.includes('grant_type=refresh_token')) {
        return jsonResponse(200, {
          access_token: 'access-new',
          refresh_token: 'refresh-new',
          expires_in: 3600,
          user: { id: 'user-1', email: 'farmer@example.test' }
        });
      }
      if (url.endsWith('/auth/v1/user')) {
        return jsonResponse(200, { id: 'user-1', email: 'farmer@example.test' });
      }
      return jsonResponse(500, {});
    }
  });
  const restored = await auth.restoreSession();
  assert.equal(restored.accessToken, 'access-new');
  assert.equal(restored.refreshToken, 'refresh-new');
  assert.ok(calls.some((c) => c.url.includes('grant_type=refresh_token')));

  // Force near-expiry to check getAccessToken refreshes again.
  clock += 3600 * 1000 - 30_000;
  const token = await auth.getAccessToken();
  assert.equal(token, 'access-new');
});

test('refresh failure clears session and restore returns null for an expired session', async () => {
  const storage = memoryStorage();
  const expired = {
    accessToken: 'expired',
    refreshToken: 'refresh-old',
    expiresAt: Date.now() - 1000,
    user: { id: 'user-1' }
  };
  storage.setItem('vyora.supabase_session', JSON.stringify(expired));
  const restoring = new SupabaseAuthClient(config, {
    storage,
    fetchImpl: async () => jsonResponse(400, { error: 'invalid_grant', error_description: 'Invalid refresh token' })
  });
  assert.equal(await restoring.restoreSession(), null);
  assert.equal(restoring.getSession(), null);
  assert.equal(storage.getItem('vyora.supabase_session'), null);

  const auth = new SupabaseAuthClient(config, {
    storage: memoryStorage(),
    fetchImpl: async (url) => {
      if (url.includes('grant_type=password')) {
        return jsonResponse(200, {
          access_token: 'access-1',
          refresh_token: 'refresh-1',
          expires_in: 3600,
          user: { id: 'user-1' }
        });
      }
      return jsonResponse(400, { error: 'invalid_grant', error_description: 'Invalid refresh token' });
    }
  });
  await auth.signIn('farmer@example.test', 'secret');
  await assert.rejects(
    () => auth.refresh(),
    (err) => err instanceof SupabaseAuthError && err.code === 'SESSION_EXPIRED'
  );
  assert.equal(auth.getSession(), null);
});

test('sign out calls logout and clears local session even on network failure', async () => {
  let posted = false;
  const storage = memoryStorage();
  const auth = new SupabaseAuthClient(config, {
    storage,
    fetchImpl: async (url) => {
      if (url.includes('grant_type=password')) {
        return jsonResponse(200, {
          access_token: 'access-1',
          refresh_token: 'refresh-1',
          expires_in: 3600,
          user: { id: 'user-1' }
        });
      }
      posted = true;
      throw new Error('network down');
    }
  });
  await auth.signIn('farmer@example.test', 'secret');
  await auth.signOut();
  assert.equal(posted, true);
  assert.equal(auth.getSession(), null);
  assert.equal(storage.getItem('vyora.supabase_session'), null);
});

test('sign up handles immediate session vs pending email confirmation', async () => {
  let mode = 'confirm';
  const auth = new SupabaseAuthClient(config, {
    storage: memoryStorage(),
    fetchImpl: async (url) => {
      assert.equal(url, 'http://auth.test/auth/v1/signup');
      if (mode === 'confirm') {
        return jsonResponse(200, { id: 'user-1', email: 'farmer@example.test' });
      }
      return jsonResponse(200, {
        access_token: 'access-1',
        refresh_token: 'refresh-1',
        expires_in: 3600,
        user: { id: 'user-1', email: 'farmer@example.test' }
      });
    }
  });
  const pending = await auth.signUp('farmer@example.test', 'secret123');
  assert.equal(pending.needsEmailConfirmation, true);
  assert.equal(pending.session, null);
  assert.equal(pending.user.id, 'user-1');
  assert.equal(auth.getSession(), null);

  mode = 'session';
  const immediate = await auth.signUp('farmer@example.test', 'secret123');
  assert.equal(immediate.needsEmailConfirmation, false);
  assert.equal(immediate.session.accessToken, 'access-1');
  assert.equal(auth.getSession().user.id, 'user-1');
});

test('sign up and auth error mapping covers account exists, weak password, invalid email, rate limit, and signup disabled', async () => {
  const cases = [
    [{ status: 422, body: { error_code: 'user_already_exists', msg: 'User already registered' } }, 'ACCOUNT_EXISTS'],
    [{ status: 422, body: { error_code: 'weak_password', msg: 'Password should be at least 6 characters.' } }, 'WEAK_PASSWORD'],
    [{ status: 400, body: { error_code: 'email_address_invalid', msg: 'Unable to validate email address' } }, 'INVALID_EMAIL'],
    [{ status: 429, body: { error: 'over_email_send_rate_limit', msg: 'email rate limit exceeded' } }, 'RATE_LIMITED'],
    [{ status: 422, body: { error_code: 'signup_disabled', msg: 'Signups not allowed for this instance' } }, 'SIGNUP_DISABLED'],
    [{ status: 400, body: { error: 'invalid_grant', error_description: 'Email not confirmed' } }, 'EMAIL_NOT_CONFIRMED']
  ];
  for (const [response, code] of cases) {
    const auth = new SupabaseAuthClient(config, {
      storage: memoryStorage(),
      fetchImpl: async () => jsonResponse(response.status, response.body)
    });
    await assert.rejects(
      () => auth.signUp('farmer@example.test', 'secret123'),
      (err) => err instanceof SupabaseAuthError && err.code === code,
      `expected ${code}`
    );
  }
});

test('sign in with unconfirmed email maps to EMAIL_NOT_CONFIRMED and updatePassword maps SAME_PASSWORD', async () => {
  const auth = new SupabaseAuthClient(config, {
    storage: memoryStorage(),
    fetchImpl: async (url) => {
      if (url.includes('grant_type=password')) {
        return jsonResponse(400, { error: 'invalid_grant', error_description: 'Email not confirmed' });
      }
      return jsonResponse(200, {});
    }
  });
  await assert.rejects(
    () => auth.signIn('farmer@example.test', 'secret'),
    (err) => err instanceof SupabaseAuthError && err.code === 'EMAIL_NOT_CONFIRMED'
  );

  const storage = memoryStorage();
  storage.setItem(
    'vyora.supabase_session',
    JSON.stringify({
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
      expiresAt: Date.now() + 3600_000,
      user: { id: 'user-1', email: 'farmer@example.test' }
    })
  );
  const resetting = new SupabaseAuthClient(config, {
    storage,
    fetchImpl: async (url, init) => {
      if (url.endsWith('/auth/v1/token?grant_type=refresh_token')) {
        return jsonResponse(200, {
          access_token: 'access-2',
          refresh_token: 'refresh-2',
          expires_in: 3600,
          user: { id: 'user-1', email: 'farmer@example.test' }
        });
      }
      assert.equal(init.method, 'PUT');
      return jsonResponse(422, { error_code: 'same_password', msg: 'New password should be different from the old password.' });
    }
  });
  await resetting.restoreSession();
  await assert.rejects(
    () => resetting.updatePassword('same-old'),
    (err) => err instanceof SupabaseAuthError && err.code === 'SAME_PASSWORD'
  );
});

test('password reset request, resend confirmation, and updatePassword send expected requests', async () => {
  const calls = [];
  const auth = new SupabaseAuthClient(config, {
    storage: memoryStorage(),
    fetchImpl: async (url, init) => {
      calls.push({ url, init });
      if (url.includes('grant_type=password')) {
        return jsonResponse(200, {
          access_token: 'access-1',
          refresh_token: 'refresh-1',
          expires_in: 3600,
          user: { id: 'user-1', email: 'farmer@example.test' }
        });
      }
      if (url.endsWith('/auth/v1/user') && init.method === 'PUT') {
        return jsonResponse(200, { id: 'user-1', email: 'farmer@example.test' });
      }
      if (url.includes('/auth/v1/recover')) return jsonResponse(200, {});
      if (url.includes('/auth/v1/resend')) return jsonResponse(200, {});
      return jsonResponse(500, {});
    }
  });
  await auth.requestPasswordReset('farmer@example.test', 'http://127.0.0.1:4173/demo');
  const recover = calls.find((c) => c.url.includes('/auth/v1/recover'));
  assert.ok(recover.url.includes('redirect_to=http%3A%2F%2F127.0.0.1%3A4173%2Fdemo'));
  assert.deepEqual(JSON.parse(recover.init.body), { email: 'farmer@example.test' });

  await auth.resendConfirmation('farmer@example.test', 'http://127.0.0.1:4173/demo');
  const resend = calls.find((c) => c.url.includes('/auth/v1/resend'));
  assert.deepEqual(JSON.parse(resend.init.body), { type: 'signup', email: 'farmer@example.test' });

  await auth.signIn('farmer@example.test', 'old-password');
  const user = await auth.updatePassword('new-password');
  assert.equal(user.id, 'user-1');
  const put = calls.find((c) => c.url.endsWith('/auth/v1/user') && c.init.method === 'PUT');
  assert.equal(put.init.headers.Authorization, 'Bearer access-1');
  assert.deepEqual(JSON.parse(put.init.body), { password: 'new-password' });
});

test('auth callback consumes recovery hash session, sets recovery mode, and cleans the URL', async () => {
  const previousWindow = globalThis.window;
  let replaced = null;
  const storage = memoryStorage();
  const location = {
    href: 'http://127.0.0.1:4173/demo#access_token=access-1&refresh_token=refresh-1&expires_in=3600&token_type=bearer&type=recovery',
    hash: '#access_token=access-1&refresh_token=refresh-1&expires_in=3600&token_type=bearer&type=recovery',
    pathname: '/demo',
    search: ''
  };
  globalThis.window = {
    location,
    history: {
      replaceState(_state, _title, next) {
        replaced = next;
      }
    }
  };
  try {
    const auth = new SupabaseAuthClient(config, {
      storage,
      fetchImpl: async (url, init) => {
        if (url.endsWith('/auth/v1/user')) {
          assert.equal(init.headers.Authorization, 'Bearer access-1');
          return jsonResponse(200, { id: 'user-1', email: 'farmer@example.test' });
        }
        return jsonResponse(500, {});
      }
    });
    const restored = await auth.restoreSession();
    assert.equal(restored.accessToken, 'access-1');
    assert.equal(auth.isRecoveryMode(), true);
    assert.equal(restored.user.email, 'farmer@example.test');
    assert.equal(replaced, '/demo');
  } finally {
    globalThis.window = previousWindow;
  }
});

test('auth callback reports expired link errors and cleans the URL', async () => {
  const previousWindow = globalThis.window;
  let replaced = null;
  const location = {
    href: 'http://127.0.0.1:4173/demo#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired',
    hash: '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired',
    pathname: '/demo',
    search: ''
  };
  globalThis.window = {
    location,
    history: {
      replaceState(_state, _title, next) {
        replaced = next;
      }
    }
  };
  try {
    const auth = new SupabaseAuthClient(config, { storage: memoryStorage(), fetchImpl: async () => jsonResponse(500, {}) });
    await assert.rejects(
      () => auth.restoreSession(),
      (err) => err instanceof SupabaseAuthError && err.code === 'EXPIRED_LINK'
    );
    assert.equal(replaced, '/demo');
  } finally {
    globalThis.window = previousWindow;
  }
});
