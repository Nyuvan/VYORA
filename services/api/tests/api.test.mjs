import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createVyoraServer, defaultAuthenticate } from '../server.mjs';
import { FileStore } from '../fileStore.mjs';
import { BloodRuntimeError } from '../bloodRunner.mjs';

async function startServer(options = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vyora-api-'));
  const storePath = path.join(dir, 'store.json');
  const store = options.store || new FileStore(storePath);
  const { server } = createVyoraServer({
    store,
    authenticate: options.authenticate || (async (req) => req.headers['x-test-user'] || 'user-a'),
    runBlood: options.runBlood
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    storePath,
    close: () => new Promise((resolve) => server.close(resolve))
  };
}

async function api(baseUrl, method, route, { user = 'user-a', body } = {}) {
  const res = await fetch(`${baseUrl}${route}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      ...(user ? { 'x-test-user': user } : {})
    },
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const json = await res.json();
  return { status: res.status, json };
}

test('end-to-end flow: farm -> field -> observation -> Blood assessment -> history -> persistence across fresh server', async () => {
  const app = await startServer();
  try {
    const farmRes = await api(app.baseUrl, 'POST', '/api/v1/farms', {
      body: { name: 'Bihar plot', district: 'Patna' }
    });
    assert.equal(farmRes.status, 201);
    assert.equal(farmRes.json.ownerId, 'user-a');

    const listRes = await api(app.baseUrl, 'GET', '/api/v1/farms');
    assert.equal(listRes.status, 200);
    assert.equal(listRes.json.total, 1);

    const fieldRes = await api(app.baseUrl, 'POST', '/api/v1/fields', {
      body: { farmId: farmRes.json.id, name: 'North field', season: 'Kharif', areaHectares: 1.2 }
    });
    assert.equal(fieldRes.status, 201);

    const getFieldRes = await api(app.baseUrl, 'GET', `/api/v1/fields/${fieldRes.json.id}`);
    assert.equal(getFieldRes.status, 200);
    assert.equal(getFieldRes.json.name, 'North field');

    const obsRes = await api(app.baseUrl, 'POST', '/api/v1/observations', {
      body: {
        fieldId: fieldRes.json.id,
        cropStage: 'V6 vegetative',
        symptoms: ['lower_leaf_yellowing'],
        standingWater: true,
        waterContext: 'heavy_rain_poor_drainage',
        notes: 'Yellowing after heavy rain'
      }
    });
    assert.equal(obsRes.status, 201);

    const assessRes = await api(app.baseUrl, 'POST', `/api/v1/observations/${obsRes.json.id}/assess`);
    assert.equal(assessRes.status, 201);
    assert.equal(assessRes.json.valid, true);
    assert.equal(assessRes.json.engineVersion, 'vyora-bihar-maize-v2');
    assert.equal(assessRes.json.version, 1);
    assert.ok(assessRes.json.hypotheses.length >= 1);
    assert.ok(assessRes.json.evidence.length >= 1);
    assert.ok(assessRes.json.recommendations.length >= 1);

    const getAssessRes = await api(app.baseUrl, 'GET', `/api/v1/assessments/${assessRes.json.id}`);
    assert.equal(getAssessRes.status, 200);
    assert.equal(getAssessRes.json.id, assessRes.json.id);

    const historyRes = await api(app.baseUrl, 'GET', `/api/v1/fields/${fieldRes.json.id}/history`);
    assert.equal(historyRes.status, 200);
    assert.equal(historyRes.json.observations.length, 1);
    assert.equal(historyRes.json.assessments.length, 1);
    assert.ok(historyRes.json.events.some((e) => e.kind === 'assessment'));

    // Fresh server instance with same store file -> data persisted on disk.
    const app2 = await startServer({ store: new FileStore(app.storePath) });
    try {
      const historyAfterRestart = await api(app2.baseUrl, 'GET', `/api/v1/fields/${fieldRes.json.id}/history`);
      assert.equal(historyAfterRestart.status, 200);
      assert.equal(historyAfterRestart.json.assessments[0].id, assessRes.json.id);
      const assessAfterRestart = await api(app2.baseUrl, 'GET', `/api/v1/assessments/${assessRes.json.id}`);
      assert.equal(assessAfterRestart.status, 200);
      assert.equal(assessAfterRestart.json.primaryHypothesis, assessRes.json.primaryHypothesis);
    } finally {
      await app2.close();
    }
  } finally {
    await app.close();
  }
});

test('validation errors reject missing required fields and invalid body', async () => {
  const app = await startServer();
  try {
    const badFarm = await api(app.baseUrl, 'POST', '/api/v1/farms', { body: { name: '' } });
    assert.equal(badFarm.status, 400);
    assert.equal(badFarm.json.error.code, 'VALIDATION_ERROR');

    const farm = await api(app.baseUrl, 'POST', '/api/v1/farms', { body: { name: 'F', district: 'D' } });
    const badField = await api(app.baseUrl, 'POST', '/api/v1/fields', { body: { farmId: farm.json.id } });
    assert.equal(badField.status, 400);

    const field = await api(app.baseUrl, 'POST', '/api/v1/fields', {
      body: { farmId: farm.json.id, name: 'Field' }
    });
    const badObs = await api(app.baseUrl, 'POST', '/api/v1/observations', {
      body: { fieldId: field.json.id, cropStage: '' }
    });
    assert.equal(badObs.status, 400);

    const res = await fetch(`${app.baseUrl}/api/v1/farms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-test-user': 'user-a' },
      body: '{not json'
    });
    assert.equal(res.status, 400);
  } finally {
    await app.close();
  }
});

test('cross-user access is prevented for fields, history, observations, assessments', async () => {
  const app = await startServer();
  try {
    const farm = await api(app.baseUrl, 'POST', '/api/v1/farms', {
      user: 'user-a',
      body: { name: 'A farm', district: 'Patna' }
    });
    const field = await api(app.baseUrl, 'POST', '/api/v1/fields', {
      user: 'user-a',
      body: { farmId: farm.json.id, name: 'A field' }
    });
    const obs = await api(app.baseUrl, 'POST', '/api/v1/observations', {
      user: 'user-a',
      body: { fieldId: field.json.id, cropStage: 'V6', symptoms: ['lower_leaf_yellowing'], standingWater: true }
    });
    const assess = await api(app.baseUrl, 'POST', `/api/v1/observations/${obs.json.id}/assess`, { user: 'user-a' });
    assert.equal(assess.status, 201);

    assert.equal((await api(app.baseUrl, 'GET', '/api/v1/farms', { user: 'user-b' })).json.total, 0);
    assert.equal((await api(app.baseUrl, 'GET', `/api/v1/fields/${field.json.id}`, { user: 'user-b' })).status, 404);
    assert.equal((await api(app.baseUrl, 'GET', `/api/v1/fields/${field.json.id}/history`, { user: 'user-b' })).status, 404);
    assert.equal((await api(app.baseUrl, 'GET', `/api/v1/assessments/${assess.json.id}`, { user: 'user-b' })).status, 404);
    assert.equal((await api(app.baseUrl, 'POST', `/api/v1/observations/${obs.json.id}/assess`, { user: 'user-b' })).status, 404);
    const bField = await api(app.baseUrl, 'POST', '/api/v1/fields', {
      user: 'user-b',
      body: { farmId: farm.json.id, name: 'Stolen field' }
    });
    assert.equal(bField.status, 404);
  } finally {
    await app.close();
  }
});

test('assessment versioning keeps historical records immutable', async () => {
  const app = await startServer();
  try {
    const farm = await api(app.baseUrl, 'POST', '/api/v1/farms', { body: { name: 'Farm', district: 'Patna' } });
    const field = await api(app.baseUrl, 'POST', '/api/v1/fields', {
      body: { farmId: farm.json.id, name: 'Field' }
    });
    const obs = await api(app.baseUrl, 'POST', '/api/v1/observations', {
      body: { fieldId: field.json.id, cropStage: 'V6', symptoms: ['lower_leaf_yellowing'] }
    });
    const a1 = await api(app.baseUrl, 'POST', `/api/v1/observations/${obs.json.id}/assess`);
    const a2 = await api(app.baseUrl, 'POST', `/api/v1/observations/${obs.json.id}/assess`);
    assert.equal(a1.json.version, 1);
    assert.equal(a2.json.version, 2);
    const old = await api(app.baseUrl, 'GET', `/api/v1/assessments/${a1.json.id}`);
    assert.equal(old.status, 200);
    assert.equal(old.json.version, 1);
    assert.notEqual(old.json.id, a2.json.id);
  } finally {
    await app.close();
  }
});

test('default dev auth ignores client-supplied user headers', async () => {
  process.env.VYORA_AUTH_MODE = 'dev';
  process.env.VYORA_DEV_USER_ID = 'env-owner';
  const app = await startServer({ authenticate: defaultAuthenticate });
  try {
    const res = await fetch(`${app.baseUrl}/api/v1/farms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-user-id': 'attacker' },
      body: JSON.stringify({ name: 'Farm', district: 'Patna' })
    });
    assert.equal(res.status, 201);
    const farm = await res.json();
    assert.equal(farm.ownerId, 'env-owner');
  } finally {
    await app.close();
    delete process.env.VYORA_DEV_USER_ID;
  }
});

test('Blood runtime failure returns structured 502 error instead of faking success', async () => {
  const app = await startServer({
    runBlood: () => {
      throw new BloodRuntimeError('Blood binary unavailable');
    }
  });
  try {
    const farm = await api(app.baseUrl, 'POST', '/api/v1/farms', { body: { name: 'Farm', district: 'Patna' } });
    const field = await api(app.baseUrl, 'POST', '/api/v1/fields', {
      body: { farmId: farm.json.id, name: 'Field' }
    });
    const obs = await api(app.baseUrl, 'POST', '/api/v1/observations', {
      body: { fieldId: field.json.id, cropStage: 'V6', symptoms: ['lower_leaf_yellowing'] }
    });
    const assess = await api(app.baseUrl, 'POST', `/api/v1/observations/${obs.json.id}/assess`);
    assert.equal(assess.status, 502);
    assert.equal(assess.json.error.code, 'BLOOD_RUNTIME_ERROR');
  } finally {
    await app.close();
  }
});
