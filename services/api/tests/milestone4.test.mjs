import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createVyoraServer } from '../server.mjs';
import { FileStore } from '../fileStore.mjs';
import { resolveConfig } from '../config.mjs';
import { LocalFileStorage } from '../storage.mjs';

async function startLocalServer() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vyora-m4-'));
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

async function api(baseUrl, method, route, { user = 'user-a', body } = {}) {
  const res = await fetch(`${baseUrl}${route}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      ...(user ? { 'x-test-user': user } : {})
    },
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const payload = await res.json().catch(() => null);
  return { status: res.status, json: payload };
}

test('profile onboarding: draft saves, incomplete completion rejected, full completion persists and later partial updates preserve fields', async () => {
  const app = await startLocalServer();
  try {
    const initial = await api(app.baseUrl, 'GET', '/api/v1/profile');
    assert.equal(initial.status, 200);
    assert.equal(initial.json.profile, null);

    const draft = await api(app.baseUrl, 'PUT', '/api/v1/profile', {
      body: { displayName: 'Ramesh Kumar', language: 'hi' }
    });
    assert.equal(draft.status, 200);
    assert.equal(draft.json.profile.displayName, 'Ramesh Kumar');
    assert.equal(draft.json.profile.language, 'hi');
    assert.equal(draft.json.profile.onboardingCompleted, false);
    assert.deepEqual(draft.json.profile.primaryCrops, []);

    const resumed = await api(app.baseUrl, 'GET', '/api/v1/profile');
    assert.equal(resumed.json.profile.displayName, 'Ramesh Kumar');
    assert.equal(resumed.json.profile.onboardingCompleted, false);

    const incomplete = await api(app.baseUrl, 'PUT', '/api/v1/profile', {
      body: { onboardingCompleted: true }
    });
    assert.equal(incomplete.status, 400);
    assert.equal(incomplete.json.error.code, 'PROFILE_INCOMPLETE');
    assert.ok(incomplete.json.error.details.some((d) => d.path === 'state'));
    assert.ok(incomplete.json.error.details.some((d) => d.path === 'district'));
    assert.ok(incomplete.json.error.details.some((d) => d.path === 'primaryCrops'));

    const completed = await api(app.baseUrl, 'PUT', '/api/v1/profile', {
      body: {
        state: 'Bihar',
        district: 'Samastipur',
        primaryCrops: ['maize', 'wheat'],
        farmingExperienceYears: 12,
        onboardingCompleted: true
      }
    });
    assert.equal(completed.status, 200);
    assert.equal(completed.json.profile.onboardingCompleted, true);
    assert.equal(completed.json.profile.district, 'Samastipur');
    assert.deepEqual(completed.json.profile.primaryCrops, ['maize', 'wheat']);
    assert.equal(completed.json.profile.farmingExperienceYears, 12);
    assert.equal(completed.json.profile.displayName, 'Ramesh Kumar');

    const languageOnly = await api(app.baseUrl, 'PATCH', '/api/v1/profile', {
      body: { language: 'en' }
    });
    assert.equal(languageOnly.status, 200);
    assert.equal(languageOnly.json.profile.language, 'en');
    assert.equal(languageOnly.json.profile.displayName, 'Ramesh Kumar');
    assert.equal(languageOnly.json.profile.district, 'Samastipur');
    assert.equal(languageOnly.json.profile.onboardingCompleted, true);

    const clearExperience = await api(app.baseUrl, 'PATCH', '/api/v1/profile', {
      body: { farmingExperienceYears: null }
    });
    assert.equal(clearExperience.status, 200);
    assert.equal(clearExperience.json.profile.farmingExperienceYears, null);

    const otherUser = await api(app.baseUrl, 'GET', '/api/v1/profile', { user: 'user-b' });
    assert.equal(otherUser.json.profile, null);
  } finally {
    await app.close();
    fs.rmSync(app.dir, { recursive: true, force: true });
  }
});

test('profile validation rejects invalid language, experience, and crop payloads', async () => {
  const app = await startLocalServer();
  try {
    const badLanguage = await api(app.baseUrl, 'PUT', '/api/v1/profile', { body: { language: 'fr' } });
    assert.equal(badLanguage.status, 400);
    assert.equal(badLanguage.json.error.code, 'VALIDATION_ERROR');

    const badYears = await api(app.baseUrl, 'PUT', '/api/v1/profile', { body: { farmingExperienceYears: 120 } });
    assert.equal(badYears.status, 400);

    const fractionalYears = await api(app.baseUrl, 'PUT', '/api/v1/profile', { body: { farmingExperienceYears: 2.5 } });
    assert.equal(fractionalYears.status, 400);

    const badCrops = await api(app.baseUrl, 'PUT', '/api/v1/profile', { body: { primaryCrops: 'maize' } });
    assert.equal(badCrops.status, 400);
  } finally {
    await app.close();
    fs.rmSync(app.dir, { recursive: true, force: true });
  }
});

test('farms and fields support extended details, editing, area units, and ownership isolation', async () => {
  const app = await startLocalServer();
  try {
    const defaultFarm = await api(app.baseUrl, 'POST', '/api/v1/farms', {
      body: { name: 'Default State Farm', district: 'Begusarai' }
    });
    assert.equal(defaultFarm.status, 201);
    assert.equal(defaultFarm.json.state, 'Bihar');
    assert.equal(defaultFarm.json.areaHectares, null);

    const farm = await api(app.baseUrl, 'POST', '/api/v1/farms', {
      body: { name: 'Mahto Family Plot', district: 'Samastipur', state: 'Bihar', areaHectares: 2.5 }
    });
    assert.equal(farm.status, 201);
    const farmId = farm.json.id;

    const updatedFarm = await api(app.baseUrl, 'PATCH', `/api/v1/farms/${farmId}`, {
      body: { name: 'Mahto Family Farm', areaHectares: 3.25 }
    });
    assert.equal(updatedFarm.status, 200);
    assert.equal(updatedFarm.json.name, 'Mahto Family Farm');
    assert.equal(updatedFarm.json.district, 'Samastipur');
    assert.equal(updatedFarm.json.state, 'Bihar');
    assert.equal(updatedFarm.json.areaHectares, 3.25);

    const clearedFarmArea = await api(app.baseUrl, 'PATCH', `/api/v1/farms/${farmId}`, {
      body: { areaHectares: null }
    });
    assert.equal(clearedFarmArea.status, 200);
    assert.equal(clearedFarmArea.json.areaHectares, null);
    assert.equal(clearedFarmArea.json.name, 'Mahto Family Farm');

    const badFarm = await api(app.baseUrl, 'PATCH', `/api/v1/farms/${farmId}`, { body: { areaHectares: -1 } });
    assert.equal(badFarm.status, 400);
    const emptyPatch = await api(app.baseUrl, 'PATCH', `/api/v1/farms/${farmId}`, { body: {} });
    assert.equal(emptyPatch.status, 400);

    const field = await api(app.baseUrl, 'POST', '/api/v1/fields', {
      body: {
        farmId,
        name: 'North Canal Plot',
        crop: 'Maize',
        season: 'Kharif',
        areaValue: 2,
        areaUnit: 'acre',
        sowingDate: '2026-06-15',
        soilDescription: 'Alluvial sandy loam',
        soilLabAvailable: true,
        soilLabSummary: 'pH 7.8, Zn 0.45 ppm'
      }
    });
    assert.equal(field.status, 201);
    const fieldId = field.json.id;
    assert.equal(field.json.crop, 'Maize');
    assert.equal(field.json.areaValue, 2);
    assert.equal(field.json.areaUnit, 'acre');
    assert.equal(field.json.areaHectares, 0.8094);
    assert.equal(field.json.sowingDate, '2026-06-15');
    assert.equal(field.json.soilLabSummary, 'pH 7.8, Zn 0.45 ppm');

    const renamed = await api(app.baseUrl, 'PATCH', `/api/v1/fields/${fieldId}`, {
      body: { name: 'North Canal Plot A' }
    });
    assert.equal(renamed.status, 200);
    assert.equal(renamed.json.name, 'North Canal Plot A');
    assert.equal(renamed.json.crop, 'Maize');
    assert.equal(renamed.json.areaValue, 2);
    assert.equal(renamed.json.areaUnit, 'acre');
    assert.equal(renamed.json.sowingDate, '2026-06-15');

    const converted = await api(app.baseUrl, 'PATCH', `/api/v1/fields/${fieldId}`, {
      body: { areaUnit: 'hectare' }
    });
    assert.equal(converted.status, 200);
    assert.equal(converted.json.areaValue, 2);
    assert.equal(converted.json.areaUnit, 'hectare');
    assert.equal(converted.json.areaHectares, 2);

    const cleared = await api(app.baseUrl, 'PATCH', `/api/v1/fields/${fieldId}`, {
      body: { sowingDate: null, soilLabSummary: null, crop: 'Rice' }
    });
    assert.equal(cleared.status, 200);
    assert.equal(cleared.json.sowingDate, null);
    assert.equal(cleared.json.soilLabSummary, null);
    assert.equal(cleared.json.crop, 'Rice');
    assert.equal(cleared.json.name, 'North Canal Plot A');

    const legacy = await api(app.baseUrl, 'POST', '/api/v1/fields', {
      body: { farmId, name: 'Legacy Plot', areaHectares: 1.5 }
    });
    assert.equal(legacy.status, 201);
    assert.equal(legacy.json.areaUnit, 'hectare');
    assert.equal(legacy.json.areaValue, 1.5);
    assert.equal(legacy.json.areaHectares, 1.5);

    const invalidDate = await api(app.baseUrl, 'POST', '/api/v1/fields', {
      body: { farmId, name: 'Bad Date Plot', sowingDate: '2026-02-31' }
    });
    assert.equal(invalidDate.status, 400);
    const invalidUnit = await api(app.baseUrl, 'PATCH', `/api/v1/fields/${fieldId}`, {
      body: { areaUnit: 'bigha' }
    });
    assert.equal(invalidUnit.status, 400);
    const emptyFieldPatch = await api(app.baseUrl, 'PATCH', `/api/v1/fields/${fieldId}`, { body: {} });
    assert.equal(emptyFieldPatch.status, 400);

    const foreignFarm = await api(app.baseUrl, 'PATCH', `/api/v1/farms/${farmId}`, {
      user: 'user-b',
      body: { name: 'Stolen Farm' }
    });
    assert.equal(foreignFarm.status, 404);
    const foreignField = await api(app.baseUrl, 'PATCH', `/api/v1/fields/${fieldId}`, {
      user: 'user-b',
      body: { name: 'Stolen Field' }
    });
    assert.equal(foreignField.status, 404);
    const foreignMissingFarm = await api(app.baseUrl, 'PATCH', '/api/v1/farms/does-not-exist', {
      user: 'user-a',
      body: { name: 'Ghost' }
    });
    assert.equal(foreignMissingFarm.status, 404);
  } finally {
    await app.close();
    fs.rmSync(app.dir, { recursive: true, force: true });
  }
});
