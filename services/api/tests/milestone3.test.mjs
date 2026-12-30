import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createVyoraServer } from '../server.mjs';
import { FileStore } from '../fileStore.mjs';
import { ConfigError, PHOTO_MAX_BYTES, resolveConfig } from '../config.mjs';
import { withSupabaseTls } from '../pgStore.mjs';
import { LocalFileStorage, StorageError, SupabaseStorage } from '../storage.mjs';

const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=',
  'base64'
);

async function startLocalServer() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vyora-m3-'));
  const store = new FileStore(path.join(dir, 'store.json'));
  const storage = new LocalFileStorage({ uploadDir: path.join(dir, 'uploads') });
  const config = resolveConfig({ VYORA_STORE_PATH: path.join(dir, 'store.json'), VYORA_UPLOAD_DIR: path.join(dir, 'uploads') });
  const { server } = createVyoraServer({
    config,
    store,
    storage,
    authenticate: async (req) => req.headers['x-test-user'] || 'user-a'
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return {
    dir,
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve) => server.close(resolve))
  };
}

async function api(baseUrl, method, route, { user = 'user-a', body, headers = {} } = {}) {
  const res = await fetch(`${baseUrl}${route}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      ...(user ? { 'x-test-user': user } : {}),
      ...headers
    },
    body: body !== undefined
      ? (Buffer.isBuffer(body) ? body : JSON.stringify(body))
      : undefined
  });
  const contentType = res.headers.get('content-type') || '';
  const payload = contentType.includes('application/json') ? await res.json() : await res.arrayBuffer();
  return { status: res.status, json: payload, contentType };
}

test('production config fails closed without database, Supabase auth, and storage credentials', () => {
  assert.throws(() => resolveConfig({ NODE_ENV: 'production' }), (err) => {
    assert.ok(err instanceof ConfigError);
    assert.match(err.message, /DATABASE_URL/);
    assert.match(err.message, /VYORA_AUTH_MODE=supabase/);
    assert.match(err.message, /SUPABASE_URL/);
    assert.match(err.message, /SUPABASE_ANON_KEY/);
    assert.match(err.message, /SUPABASE_SECRET_KEY/);
    return true;
  });

  assert.throws(
    () => resolveConfig({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://example',
      SUPABASE_URL: 'https://example.supabase.co',
      SUPABASE_ANON_KEY: 'anon',
      SUPABASE_SECRET_KEY: 'service',
      VYORA_AUTH_MODE: 'dev'
    }),
    /VYORA_AUTH_MODE=supabase/
  );

  const ok = resolveConfig({
    NODE_ENV: 'production',
    DATABASE_URL: 'postgresql://example',
    VYORA_AUTH_MODE: 'supabase',
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_ANON_KEY: 'anon',
    SUPABASE_SECRET_KEY: 'service'
  });
  assert.equal(ok.production, true);
  assert.equal(ok.authMode, 'supabase');
  assert.equal(ok.storageMode, 'supabase');
  assert.equal(ok.storageBucket, 'field-photos');
});

test('resolveConfig prefers SUPABASE_SECRET_KEY and falls back to legacy SUPABASE_SERVICE_ROLE_KEY', () => {
  const base = {
    NODE_ENV: 'production',
    DATABASE_URL: 'postgresql://example',
    VYORA_AUTH_MODE: 'supabase',
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_ANON_KEY: 'anon'
  };
  assert.throws(() => resolveConfig(base), /SUPABASE_SECRET_KEY/);

  const withNew = resolveConfig({ ...base, SUPABASE_SECRET_KEY: 'sb_secret_new', SUPABASE_SERVICE_ROLE_KEY: 'legacy' });
  assert.equal(withNew.supabaseSecretKey, 'sb_secret_new');
  assert.equal(withNew.storageMode, 'supabase');

  const withLegacyOnly = resolveConfig({ ...base, SUPABASE_SERVICE_ROLE_KEY: 'legacy' });
  assert.equal(withLegacyOnly.supabaseSecretKey, 'legacy');
  assert.equal(withLegacyOnly.storageMode, 'supabase');
});

test('SupabaseStorage sends the secret key as apikey and Bearer token', () => {
  const storage = new SupabaseStorage({ supabaseUrl: 'https://example.supabase.co', secretKey: 'sb_secret_new', bucket: 'field-photos' });
  const headers = storage.headers();
  assert.equal(headers.apikey, 'sb_secret_new');
  assert.equal(headers.Authorization, 'Bearer sb_secret_new');
});

test('server refuses to start with a production config that uses dev authentication', () => {
  const config = resolveConfig({ VYORA_STORE_PATH: path.join(os.tmpdir(), `vyora-${process.pid}.json`) });
  assert.throws(
    () => createVyoraServer({ ...{ config: { ...config, production: true, authMode: 'dev' } }, store: new FileStore(path.join(os.tmpdir(), `vyora-${process.pid}.json`)) }),
    /VYORA_AUTH_MODE=supabase/
  );
});

test('Supabase PostgreSQL URLs use verified TLS by default without overriding explicit settings', () => {
  const ca = '/opt/supabase/ca.pem';
  const base = 'postgresql://postgres:pw@aws-0-eu-central-1.pooler.supabase.com:5432/postgres';
  const secured = new URL(withSupabaseTls(base, ca));
  assert.equal(secured.searchParams.get('sslmode'), 'verify-full');
  assert.equal(secured.searchParams.get('sslrootcert'), ca);

  const explicit = `${base}?sslmode=verify-full&sslrootcert=%2Fcustom%2Fca.pem`;
  assert.equal(withSupabaseTls(explicit, ca), explicit);
  assert.equal(withSupabaseTls('postgresql://postgres:pw@127.0.0.1:5432/postgres', ca), 'postgresql://postgres:pw@127.0.0.1:5432/postgres');
  assert.equal(withSupabaseTls(base, null), base);
});

test('health endpoint reports store and storage status', async () => {
  const app = await startLocalServer();
  try {
    const res = await api(app.baseUrl, 'GET', '/health', { user: null });
    assert.equal(res.status, 200);
    assert.equal(res.json.ok, true);
    assert.equal(res.json.database, 'file');
    assert.equal(res.json.storage, 'local');
    assert.equal(res.json.auth, 'dev');
  } finally {
    await app.close();
  }
});

test('private photo upload, retrieval, validation, and ownership in local dev store', async () => {
  const app = await startLocalServer();
  try {
    const farm = await api(app.baseUrl, 'POST', '/api/v1/farms', { body: { name: 'Farm', district: 'Patna' } });
    const field = await api(app.baseUrl, 'POST', '/api/v1/fields', { body: { farmId: farm.json.id, name: 'Field' } });
    const obs = await api(app.baseUrl, 'POST', '/api/v1/observations', {
      body: { fieldId: field.json.id, cropStage: 'V6', symptoms: ['lower_leaf_yellowing'], standingWater: true }
    });

    const upload = await api(app.baseUrl, 'POST', `/api/v1/observations/${obs.json.id}/photos`, {
      body: PNG_1X1,
      headers: { 'content-type': 'image/png', 'x-file-name': encodeURIComponent('eastern-edge.png') }
    });
    assert.equal(upload.status, 201);
    assert.equal(upload.json.fileName, 'eastern-edge.png');
    assert.equal(upload.json.mimeType, 'image/png');
    assert.equal(upload.json.sizeBytes, PNG_1X1.length);
    assert.ok(upload.json.url.startsWith('/api/v1/photographs/'));
    assert.equal(upload.json.storagePath, undefined);

    const content = await api(app.baseUrl, 'GET', upload.json.url);
    assert.equal(content.status, 200);
    assert.equal(content.contentType, 'image/png');
    assert.deepEqual(Buffer.from(content.json), PNG_1X1);

    const list = await api(app.baseUrl, 'GET', `/api/v1/observations/${obs.json.id}/photos`);
    assert.equal(list.status, 200);
    assert.equal(list.json.items.length, 1);
    assert.equal(list.json.items[0].id, upload.json.id);

    const urlRes = await api(app.baseUrl, 'GET', `/api/v1/photographs/${upload.json.id}/url`);
    assert.equal(urlRes.status, 200);
    assert.ok(urlRes.json.url.includes(upload.json.id));

    const history = await api(app.baseUrl, 'GET', `/api/v1/fields/${field.json.id}/history`);
    assert.equal(history.status, 200);
    assert.equal(history.json.photographs.length, 1);
    assert.equal(history.json.observations[0].photos.length, 1);
    assert.ok(history.json.observations[0].photos[0].url);

    // Blood sees the persisted photo metadata count.
    const assess = await api(app.baseUrl, 'POST', `/api/v1/observations/${obs.json.id}/assess`);
    assert.equal(assess.status, 201);
    const canopy = assess.json.rawResult.root_zone_layers.find((layer) => layer.id === 'canopy');
    assert.match(canopy.epistemic_warning, /photo/i);

    // Cross-user isolation for photo metadata and bytes.
    assert.equal((await api(app.baseUrl, 'GET', upload.json.url, { user: 'user-b' })).status, 404);
    assert.equal((await api(app.baseUrl, 'GET', `/api/v1/photographs/${upload.json.id}/url`, { user: 'user-b' })).status, 404);
    assert.equal((await api(app.baseUrl, 'GET', `/api/v1/observations/${obs.json.id}/photos`, { user: 'user-b' })).status, 404);
    const stealUpload = await api(app.baseUrl, 'POST', `/api/v1/observations/${obs.json.id}/photos`, {
      user: 'user-b',
      body: PNG_1X1,
      headers: { 'content-type': 'image/png' }
    });
    assert.equal(stealUpload.status, 404);

    // Validation failures.
    const badType = await api(app.baseUrl, 'POST', `/api/v1/observations/${obs.json.id}/photos`, {
      body: Buffer.from('GIF89a'),
      headers: { 'content-type': 'image/gif' }
    });
    assert.equal(badType.status, 415);
    assert.equal(badType.json.error.code, 'UNSUPPORTED_MEDIA_TYPE');

    const mismatched = await api(app.baseUrl, 'POST', `/api/v1/observations/${obs.json.id}/photos`, {
      body: Buffer.from('<html>not an image</html>'),
      headers: { 'content-type': 'image/png' }
    });
    assert.equal(mismatched.status, 415);
    assert.equal(mismatched.json.error.code, 'UNSUPPORTED_MEDIA_TYPE');

    const empty = await api(app.baseUrl, 'POST', `/api/v1/observations/${obs.json.id}/photos`, {
      body: Buffer.alloc(0),
      headers: { 'content-type': 'image/png' }
    });
    assert.equal(empty.status, 400);

    const tooLarge = await api(app.baseUrl, 'POST', `/api/v1/observations/${obs.json.id}/photos`, {
      body: Buffer.alloc(PHOTO_MAX_BYTES + 1, 1),
      headers: { 'content-type': 'image/png' }
    });
    assert.equal(tooLarge.status, 413);
    assert.equal(tooLarge.json.error.code, 'PHOTO_TOO_LARGE');

    const missingObs = await api(app.baseUrl, 'POST', '/api/v1/observations/does-not-exist/photos', {
      body: PNG_1X1,
      headers: { 'content-type': 'image/png' }
    });
    assert.equal(missingObs.status, 404);
  } finally {
    await app.close();
    fs.rmSync(app.dir, { recursive: true, force: true });
  }
});

test('follow-up input is validated', async () => {
  const app = await startLocalServer();
  try {
    const farm = await api(app.baseUrl, 'POST', '/api/v1/farms', { body: { name: 'Farm', district: 'Patna' } });
    const field = await api(app.baseUrl, 'POST', '/api/v1/fields', { body: { farmId: farm.json.id, name: 'Field' } });
    const bad = await api(app.baseUrl, 'POST', `/api/v1/fields/${field.json.id}/follow-ups`, {
      body: { details: 'missing title' }
    });
    assert.equal(bad.status, 400);
    assert.equal(bad.json.error.code, 'VALIDATION_ERROR');
    const good = await api(app.baseUrl, 'POST', `/api/v1/fields/${field.json.id}/follow-ups`, {
      body: { kind: 'intervention', title: 'Opened drain', details: 'Cleared outlet' }
    });
    assert.equal(good.status, 201);
  } finally {
    await app.close();
    fs.rmSync(app.dir, { recursive: true, force: true });
  }
});

test('invalid observation is rejected by real Blood with 422 and not persisted as an assessment', async () => {
  const app = await startLocalServer();
  try {
    const farm = await api(app.baseUrl, 'POST', '/api/v1/farms', { body: { name: 'Farm', district: 'Patna' } });
    const field = await api(app.baseUrl, 'POST', '/api/v1/fields', { body: { farmId: farm.json.id, name: 'Field' } });
    const obs = await api(app.baseUrl, 'POST', '/api/v1/observations', {
      body: { fieldId: field.json.id, cropStage: 'V6', symptoms: [], standingWater: false }
    });
    assert.equal(obs.status, 201);
    const assess = await api(app.baseUrl, 'POST', `/api/v1/observations/${obs.json.id}/assess`);
    assert.equal(assess.status, 422);
    assert.equal(assess.json.error.code, 'INVALID_OBSERVATION');
    assert.equal(assess.json.error.details.valid, false);
    const history = await api(app.baseUrl, 'GET', `/api/v1/fields/${field.json.id}/history`);
    assert.equal(history.json.assessments.length, 0);
  } finally {
    await app.close();
    fs.rmSync(app.dir, { recursive: true, force: true });
  }
});

test('photo storage failure returns 502 and leaves no photograph metadata', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vyora-storefail-'));
  const config = resolveConfig({ VYORA_STORE_PATH: path.join(dir, 'store.json'), VYORA_UPLOAD_DIR: path.join(dir, 'uploads') });
  const { server } = createVyoraServer({
    config,
    store: new FileStore(path.join(dir, 'store.json')),
    storage: {
      type: 'local',
      async upload() {
        throw new StorageError('Photo storage service is unavailable', 502, 'STORAGE_UNAVAILABLE');
      },
      async remove() {},
      read() {
        throw new Error('not used');
      }
    },
    authenticate: async () => 'user-a'
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  try {
    const farm = await api(baseUrl, 'POST', '/api/v1/farms', { body: { name: 'Farm', district: 'Patna' } });
    const field = await api(baseUrl, 'POST', '/api/v1/fields', { body: { farmId: farm.json.id, name: 'Field' } });
    const obs = await api(baseUrl, 'POST', '/api/v1/observations', {
      body: { fieldId: field.json.id, cropStage: 'V6', symptoms: ['lower_leaf_yellowing'] }
    });
    const upload = await api(baseUrl, 'POST', `/api/v1/observations/${obs.json.id}/photos`, {
      body: PNG_1X1,
      headers: { 'content-type': 'image/png' }
    });
    assert.equal(upload.status, 502);
    assert.equal(upload.json.error.code, 'STORAGE_UNAVAILABLE');
    const list = await api(baseUrl, 'GET', `/api/v1/observations/${obs.json.id}/photos`);
    assert.equal(list.json.items.length, 0);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Supabase auth mode rejects missing bearer tokens with AUTH_REQUIRED', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vyora-auth-'));
  const config = resolveConfig({
    VYORA_STORE_PATH: path.join(dir, 'store.json'),
    VYORA_UPLOAD_DIR: path.join(dir, 'uploads'),
    VYORA_AUTH_MODE: 'supabase',
    SUPABASE_URL: 'http://127.0.0.1:1',
    SUPABASE_ANON_KEY: 'anon-key'
  });
  const { server } = createVyoraServer({
    config,
    store: new FileStore(path.join(dir, 'store.json')),
    storage: new LocalFileStorage({ uploadDir: path.join(dir, 'uploads') })
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  try {
    const noToken = await api(baseUrl, 'GET', '/api/v1/farms', { user: null });
    assert.equal(noToken.status, 401);
    assert.equal(noToken.json.error.code, 'AUTH_REQUIRED');
    const malformed = await api(baseUrl, 'GET', '/api/v1/farms', { user: null, headers: { authorization: 'Bearer' } });
    assert.equal(malformed.status, 401);
    assert.equal(malformed.json.error.code, 'AUTH_REQUIRED');
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
