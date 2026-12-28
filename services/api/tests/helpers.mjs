import assert from 'node:assert/strict';

export function supabaseTestEnv(env = process.env) {
  const required = {
    DATABASE_URL: env.DATABASE_URL,
    SUPABASE_URL: env.SUPABASE_URL,
    SUPABASE_ANON_KEY: env.SUPABASE_ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY: env.SUPABASE_SERVICE_ROLE_KEY
  };
  const missing = Object.entries(required).filter(([, value]) => !value).map(([key]) => key);
  return { configured: missing.length === 0, missing, ...required };
}

export function skipReason(missing) {
  return `Live Supabase integration requires ${missing.join(', ')} (external credentials or local Supabase stack)`;
}

export async function createSupabaseUser({ supabaseUrl, serviceRoleKey, password, email }) {
  const res = await fetch(`${supabaseUrl}/auth/v1/admin/users`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      apikey: serviceRoleKey,
      Authorization: `Bearer ${serviceRoleKey}`
    },
    body: JSON.stringify({ email, password, email_confirm: true })
  });
  const body = await res.json().catch(() => ({}));
  assert.equal(res.status, 200, `admin create user failed: ${res.status} ${body.msg || body.error || ''}`);
  assert.ok(body.id, 'admin create user returned no id');
  return { id: body.id, email, password };
}

export async function deleteSupabaseUser({ supabaseUrl, serviceRoleKey, userId }) {
  try {
    await fetch(`${supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(userId)}`, {
      method: 'DELETE',
      headers: { apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}` }
    });
  } catch {
    // Best-effort test cleanup.
  }
}

export async function supabaseSignIn({ supabaseUrl, anonKey, email, password }) {
  const res = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', apikey: anonKey },
    body: JSON.stringify({ email, password })
  });
  const body = await res.json().catch(() => ({}));
  assert.equal(res.status, 200, `password sign-in failed: ${res.status} ${body.error_description || body.msg || ''}`);
  assert.ok(body.access_token && body.refresh_token, 'sign-in response missing tokens');
  return body;
}

export async function supabaseRefresh({ supabaseUrl, anonKey, refreshToken }) {
  const res = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=refresh_token`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', apikey: anonKey },
    body: JSON.stringify({ refresh_token: refreshToken })
  });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body };
}

export async function startServer({ config, store, storage, authenticate, runBlood } = {}) {
  const { createVyoraServer } = await import('../server.mjs');
  const created = createVyoraServer({ config, store, storage, authenticate, runBlood });
  await new Promise((resolve) => created.server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${created.server.address().port}`;
  return {
    baseUrl,
    ...created,
    close: async () => {
      await new Promise((resolve) => created.server.close(resolve));
      if (created.store && typeof created.store.close === 'function' && !store) {
        await created.store.close();
      }
    }
  };
}

export async function apiRequest(baseUrl, method, route, { token, body, headers = {} } = {}) {
  const isBinary = Buffer.isBuffer(body);
  const res = await fetch(`${baseUrl}${route}`, {
    method,
    headers: {
      ...(body !== undefined && !isBinary ? { 'content-type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers
    },
    body: body === undefined ? undefined : isBinary ? body : JSON.stringify(body)
  });
  const contentType = res.headers.get('content-type') || '';
  const payload = contentType.includes('application/json') ? await res.json() : await res.arrayBuffer();
  return { status: res.status, json: payload, contentType, headers: res.headers };
}
