import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createVyoraServer } from '../server.mjs';
import { FileStore } from '../fileStore.mjs';
import { resolveConfig } from '../config.mjs';
import { LocalFileStorage } from '../storage.mjs';
import { BloodRuntimeError } from '../bloodRunner.mjs';

const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=',
  'base64'
);

async function startLocalServer(options = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vyora-m5-'));
  const store = options.store || new FileStore(path.join(dir, 'store.json'));
  const storage = new LocalFileStorage({ uploadDir: path.join(dir, 'uploads') });
  const config = resolveConfig({ VYORA_STORE_PATH: path.join(dir, 'store.json'), VYORA_UPLOAD_DIR: path.join(dir, 'uploads') });
  const { server } = createVyoraServer({
    config,
    store,
    storage,
    authenticate: async (req) => req.headers['x-test-user'] || 'user-a',
    ...options
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return {
    dir,
    store,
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
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const payload = await res.json().catch(() => null);
  return { status: res.status, json: payload };
}

async function seedField(baseUrl, user = 'user-a', name = 'North field') {
  const farm = await api(baseUrl, 'POST', '/api/v1/farms', { user, body: { name: `${name} farm`, district: 'Patna' } });
  const field = await api(baseUrl, 'POST', '/api/v1/fields', {
    user,
    body: { farmId: farm.json.id, name, crop: 'Maize', season: 'Kharif', sowingDate: '2026-06-15' }
  });
  return { farm: farm.json, field: field.json };
}

async function createObservation(baseUrl, fieldId, data = {}, user = 'user-a') {
  const res = await api(baseUrl, 'POST', '/api/v1/observations', {
    user,
    body: {
      fieldId,
      cropStage: 'V6 vegetative',
      symptoms: ['lower_leaf_yellowing'],
      standingWater: true,
      waterContext: 'heavy_rain_poor_drainage',
      notes: 'Yellowing after heavy rain',
      ...data
    }
  });
  assert.equal(res.status, 201);
  return res.json;
}

test('field timeline: stable ordering, filters, pagination, provenance and owner isolation', async () => {
  const app = await startLocalServer();
  try {
    const { field } = await seedField(app.baseUrl);
    assert.ok(field.id);

    const obs = await createObservation(app.baseUrl, field.id);
    await createObservation(app.baseUrl, field.id, {
      recordedAt: '2026-06-25T08:00:00.000Z',
      symptoms: ['lower_leaf_yellowing', 'patchy_stunting'],
      standingWater: false
    });
    const assess = await api(app.baseUrl, 'POST', `/api/v1/observations/${obs.id}/assess`);
    assert.equal(assess.status, 201);

    const photoRes = await fetch(`${app.baseUrl}/api/v1/observations/${obs.id}/photos`, {
      method: 'POST',
      headers: { 'content-type': 'image/png', 'x-test-user': 'user-a', 'x-file-name': 'leaf.png' },
      body: PNG_1X1
    });
    assert.equal(photoRes.status, 201);

    const stage = await api(app.baseUrl, 'POST', `/api/v1/fields/${field.id}/crop-stages`, {
      body: { stage: 'vegetative_growth', observedOn: '2026-06-20', notes: 'Six leaves visible' }
    });
    assert.equal(stage.status, 201);
    assert.equal(stage.json.provenance, 'farmer_reported');

    const intervention = await api(app.baseUrl, 'POST', `/api/v1/fields/${field.id}/interventions`, {
      body: { type: 'drainage', date: '2026-06-21', description: 'Opened field drain', notes: 'Water flowed out' }
    });
    assert.equal(intervention.status, 201);
    assert.equal(intervention.json.type, 'drainage');
    assert.equal(intervention.json.provenance, 'farmer_reported');

    const followUp = await api(app.baseUrl, 'POST', `/api/v1/fields/${field.id}/follow-ups`, {
      body: { reason: 'Check yellowing', dueDate: '2026-06-28', observationId: obs.id }
    });
    assert.equal(followUp.status, 201);
    assert.equal(followUp.json.status, 'pending');
    assert.equal(followUp.json.provenance, 'farmer_reported');

    const patchCycle = await api(app.baseUrl, 'PATCH', `/api/v1/fields/${field.id}/crop-cycle`, {
      body: { notes: 'Drainage improved field', harvestDate: '2026-10-10', harvestQuantity: 18, harvestUnit: 'quintal' }
    });
    assert.equal(patchCycle.status, 200);

    const all = await api(app.baseUrl, 'GET', `/api/v1/fields/${field.id}/timeline?limit=100`);
    assert.equal(all.status, 200);
    assert.ok(all.json.total >= 11);
    const types = new Set(all.json.items.map((e) => e.eventType));
    for (const expected of [
      'field_created', 'crop_planted', 'observation_submitted', 'assessment_generated',
      'photograph_uploaded', 'crop_stage_recorded', 'intervention_recorded',
      'follow_up_scheduled', 'harvest_recorded', 'field_info_updated'
    ]) {
      assert.ok(types.has(expected), `timeline should include ${expected}`);
    }
    const assessmentEvent = all.json.items.find((e) => e.eventType === 'assessment_generated');
    assert.equal(assessmentEvent.provenance, 'inferred');
    const obsEvent = all.json.items.find((e) => e.eventType === 'observation_submitted');
    assert.equal(obsEvent.provenance, 'observed');
    const photoEvent = all.json.items.find((e) => e.eventType === 'photograph_uploaded');
    assert.equal(photoEvent.provenance, 'observed');
    assert.ok(photoEvent.data.url);
    assert.equal(photoEvent.provenance, 'observed');

    const again = await api(app.baseUrl, 'GET', `/api/v1/fields/${field.id}/timeline?limit=100`);
    assert.deepEqual(again.json.items.map((e) => e.id), all.json.items.map((e) => e.id));

    const filtered = await api(app.baseUrl, 'GET', `/api/v1/fields/${field.id}/timeline?filter=observations`);
    assert.equal(filtered.json.total, 2);
    assert.ok(filtered.json.items.every((e) => e.eventType === 'observation_submitted'));

    const page1 = await api(app.baseUrl, 'GET', `/api/v1/fields/${field.id}/timeline?filter=all&limit=3&offset=0`);
    const page2 = await api(app.baseUrl, 'GET', `/api/v1/fields/${field.id}/timeline?filter=all&limit=3&offset=3`);
    assert.equal(page1.json.items.length, 3);
    assert.equal(page2.json.items.length, 3);
    assert.equal(page1.json.hasMore, true);
    assert.equal(new Set([...page1.json.items, ...page2.json.items].map((e) => e.id)).size, 6);

    const badFilter = await api(app.baseUrl, 'GET', `/api/v1/fields/${field.id}/timeline?filter=unknown`);
    assert.equal(badFilter.status, 400);

    const other = await api(app.baseUrl, 'GET', `/api/v1/fields/${field.id}/timeline`, { user: 'user-b' });
    assert.equal(other.status, 404);
    const otherIntelligence = await api(app.baseUrl, 'GET', `/api/v1/fields/${field.id}/intelligence`, { user: 'user-b' });
    assert.equal(otherIntelligence.status, 404);

    const noDelete = await api(app.baseUrl, 'DELETE', `/api/v1/fields/${field.id}/timeline`);
    assert.equal(noDelete.status, 404);
  } finally {
    await app.close();
    fs.rmSync(app.dir, { recursive: true, force: true });
  }
});

test('crop lifecycle: stage history, corrections preserve history, harvest and validation', async () => {
  const app = await startLocalServer();
  try {
    const { field } = await seedField(app.baseUrl);
    const initial = await api(app.baseUrl, 'GET', `/api/v1/fields/${field.id}/crop-cycle`);
    assert.equal(initial.status, 200);
    assert.equal(initial.json.crop, 'Maize');
    assert.equal(initial.json.sowingDate, '2026-06-15');
    assert.equal(initial.json.currentStage, null);
    assert.equal(initial.json.missing.cropStage, true);

    const badStage = await api(app.baseUrl, 'POST', `/api/v1/fields/${field.id}/crop-stages`, {
      body: { stage: 'flowering' }
    });
    assert.equal(badStage.status, 400);

    const first = await api(app.baseUrl, 'POST', `/api/v1/fields/${field.id}/crop-stages`, {
      body: { stage: 'vegetative_growth', observedOn: '2026-06-20', notes: 'V6 leaves' }
    });
    assert.equal(first.status, 201);
    const second = await api(app.baseUrl, 'POST', `/api/v1/fields/${field.id}/crop-stages`, {
      body: { stage: 'tasseling', observedOn: '2026-07-20' }
    });
    assert.equal(second.status, 201);
    const correction = await api(app.baseUrl, 'POST', `/api/v1/fields/${field.id}/crop-stages`, {
      body: { stage: 'silking', observedOn: '2026-07-20', notes: 'Corrected stage', correctsStageId: second.json.id }
    });
    assert.equal(correction.status, 201);
    assert.equal(correction.json.supersedesStageId, second.json.id);
    assert.equal(correction.json.isCorrection, true);

    const maliciousCorrection = await api(app.baseUrl, 'POST', `/api/v1/fields/${field.id}/crop-stages`, {
      user: 'user-b',
      body: { stage: 'maturity', correctsStageId: second.json.id }
    });
    assert.equal(maliciousCorrection.status, 404);

    const cycle = await api(app.baseUrl, 'GET', `/api/v1/fields/${field.id}/crop-cycle`);
    assert.equal(cycle.json.stageHistory.length, 3);
    assert.equal(cycle.json.currentStage.stage, 'silking');
    assert.equal(cycle.json.currentStage.observedOn, '2026-07-20');
    const superseded = cycle.json.stageHistory.find((s) => s.id === second.json.id);
    assert.equal(superseded.supersedesStageId, null);

    const badHarvest = await api(app.baseUrl, 'PATCH', `/api/v1/fields/${field.id}/crop-cycle`, {
      body: { harvestDate: '2026-01-01' }
    });
    assert.equal(badHarvest.status, 400);
    assert.equal(badHarvest.json.error.code, 'VALIDATION_ERROR');

    const badQuantity = await api(app.baseUrl, 'PATCH', `/api/v1/fields/${field.id}/crop-cycle`, {
      body: { harvestQuantity: -3 }
    });
    assert.equal(badQuantity.status, 400);

    const updated = await api(app.baseUrl, 'PATCH', `/api/v1/fields/${field.id}/crop-cycle`, {
      body: { harvestDate: '2026-10-12', harvestQuantity: 22.5, harvestUnit: 'quintal', notes: 'Good grain fill' }
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.json.harvestQuantity, 22.5);
    assert.equal(updated.json.harvestUnit, 'quintal');
    assert.equal(updated.json.missing.harvestDate, false);
    assert.equal(updated.json.missing.harvestQuantity, false);
    assert.equal(updated.json.missing.cropCycleNotes, false);

    const otherCycle = await api(app.baseUrl, 'GET', `/api/v1/fields/${field.id}/crop-cycle`, { user: 'user-b' });
    assert.equal(otherCycle.status, 404);
    const otherStage = await api(app.baseUrl, 'POST', `/api/v1/fields/${field.id}/crop-stages`, {
      user: 'user-b',
      body: { stage: 'sowing' }
    });
    assert.equal(otherStage.status, 404);
  } finally {
    await app.close();
    fs.rmSync(app.dir, { recursive: true, force: true });
  }
});

test('interventions and follow-ups: validation, schedule, overdue, complete, cancel, persistence', async () => {
  const app = await startLocalServer();
  try {
    const { field } = await seedField(app.baseUrl);
    const obs = await createObservation(app.baseUrl, field.id);

    const badIntervention = await api(app.baseUrl, 'POST', `/api/v1/fields/${field.id}/interventions`, {
      body: { type: 'chemical_spray' }
    });
    assert.equal(badIntervention.status, 400);

    const intervention = await api(app.baseUrl, 'POST', `/api/v1/fields/${field.id}/interventions`, {
      body: {
        type: 'fertilizer',
        date: '2026-06-22',
        description: 'Top dressed urea',
        product: 'Urea',
        quantity: 25,
        unit: 'kg',
        notes: 'After rain stopped'
      }
    });
    assert.equal(intervention.status, 201);
    assert.equal(intervention.json.product, 'Urea');
    assert.equal(intervention.json.quantity, 25);
    assert.equal(intervention.json.unit, 'kg');
    assert.equal(intervention.json.date, '2026-06-22');

    const listInt = await api(app.baseUrl, 'GET', `/api/v1/fields/${field.id}/interventions`);
    assert.equal(listInt.status, 200);
    assert.equal(listInt.json.items.length, 1);
    assert.equal((await api(app.baseUrl, 'GET', `/api/v1/fields/${field.id}/interventions`, { user: 'user-b' })).status, 404);

    const badFollowUp = await api(app.baseUrl, 'POST', `/api/v1/fields/${field.id}/follow-ups`, {
      body: { details: 'missing reason' }
    });
    assert.equal(badFollowUp.status, 400);

    const scheduled = await api(app.baseUrl, 'POST', `/api/v1/fields/${field.id}/follow-ups`, {
      body: {
        reason: 'Recheck lower leaves',
        dueDate: '2020-01-01',
        observationId: obs.id,
        notes: 'Compare with photo'
      }
    });
    assert.equal(scheduled.status, 201);
    assert.equal(scheduled.json.status, 'pending');
    assert.equal(scheduled.json.dueDate, '2020-01-01');
    assert.equal(scheduled.json.isOverdue, true);

    const pendingList = await api(app.baseUrl, 'GET', `/api/v1/fields/${field.id}/follow-ups`);
    assert.equal(pendingList.status, 200);
    assert.equal(pendingList.json.items.length, 1);
    assert.equal((await api(app.baseUrl, 'GET', `/api/v1/fields/${field.id}/follow-ups`, { user: 'user-b' })).status, 404);

    const badPatch = await api(app.baseUrl, 'PATCH', `/api/v1/follow-ups/${scheduled.json.id}`, {
      body: { status: 'done' }
    });
    assert.equal(badPatch.status, 400);

    const complete = await api(app.baseUrl, 'PATCH', `/api/v1/follow-ups/${scheduled.json.id}`, {
      body: { status: 'completed', outcomeNotes: 'Leaves greening; no standing water' }
    });
    assert.equal(complete.status, 200);
    assert.equal(complete.json.status, 'completed');
    assert.equal(complete.json.outcomeNotes, 'Leaves greening; no standing water');
    assert.ok(complete.json.completedAt);
    assert.equal(complete.json.isOverdue, false);

    const reopen = await api(app.baseUrl, 'PATCH', `/api/v1/follow-ups/${scheduled.json.id}`, {
      body: { status: 'pending' }
    });
    assert.equal(reopen.status, 409);
    assert.equal(reopen.json.error.code, 'FOLLOW_UP_CLOSED');

    const otherComplete = await api(app.baseUrl, 'PATCH', `/api/v1/follow-ups/${scheduled.json.id}`, {
      user: 'user-b',
      body: { status: 'cancelled' }
    });
    assert.equal(otherComplete.status, 404);

    const second = await api(app.baseUrl, 'POST', `/api/v1/fields/${field.id}/follow-ups`, {
      body: { reason: 'Check drain outlet', dueDate: '2026-07-01' }
    });
    const cancelled = await api(app.baseUrl, 'PATCH', `/api/v1/follow-ups/${second.json.id}`, {
      body: { status: 'cancelled' }
    });
    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.json.status, 'cancelled');

    const timeline = await api(app.baseUrl, 'GET', `/api/v1/fields/${field.id}/timeline?filter=follow_ups`);
    assert.equal(timeline.json.items.filter((e) => e.eventType === 'follow_up_scheduled').length, 2);
    assert.equal(timeline.json.items.filter((e) => e.eventType === 'follow_up_completed').length, 1);
    assert.equal(timeline.json.items.filter((e) => e.eventType === 'follow_up_cancelled').length, 1);

    const filteredInt = await api(app.baseUrl, 'GET', `/api/v1/fields/${field.id}/timeline?filter=interventions`);
    assert.equal(filteredInt.json.total, 1);

    const persisted = await startLocalServer({ store: new FileStore(app.store.filePath) });
    try {
      const afterReload = await api(persisted.baseUrl, 'GET', `/api/v1/fields/${field.id}/follow-ups`);
      assert.equal(afterReload.status, 200);
      assert.equal(afterReload.json.items.length, 2);
      assert.equal(afterReload.json.items.find((f) => f.id === scheduled.json.id).outcomeNotes, 'Leaves greening; no standing water');
    } finally {
      await persisted.close();
    }
  } finally {
    await app.close();
    fs.rmSync(app.dir, { recursive: true, force: true });
  }
});

test('observation comparison and assessment evolution use Blood and preserve versions', async () => {
  const app = await startLocalServer();
  try {
    const { field } = await seedField(app.baseUrl);
    const first = await createObservation(app.baseUrl, field.id, {
      recordedAt: '2026-06-20T08:00:00.000Z',
      cropStage: 'V4_V6',
      symptoms: ['lower_leaf_yellowing', 'patchy_stunting'],
      standingWater: true
    });
    const second = await createObservation(app.baseUrl, field.id, {
      recordedAt: '2026-06-24T08:00:00.000Z',
      cropStage: 'V8_V12',
      symptoms: ['lower_leaf_yellowing', 'wilting_wet_soil'],
      standingWater: false
    });

    const comparison = await api(app.baseUrl, 'GET', `/api/v1/observations/${second.id}/comparison/${first.id}`);
    assert.equal(comparison.status, 200);
    assert.equal(comparison.json.earlier.id, first.id);
    assert.equal(comparison.json.later.id, second.id);
    assert.equal(comparison.json.comparison.valid, true);
    assert.equal(comparison.json.comparison.meaningful, true);
    assert.equal(comparison.json.comparison.standing_water_status, 'no_longer_reported');
    assert.equal(comparison.json.comparison.crop_stage_changed, true);
    const statuses = Object.fromEntries(comparison.json.comparison.symptom_changes.map((c) => [c.item, c.status]));
    assert.equal(statuses.lower_leaf_yellowing, 'persistent');
    assert.equal(statuses.patchy_stunting, 'no_longer_reported');
    assert.equal(statuses.wilting_wet_soil, 'new');
    assert.ok(comparison.json.comparison.missing_information.some((m) => m.code === 'soil_test_not_recorded_either' && m.provenance === 'missing'));

    const same = await api(app.baseUrl, 'GET', `/api/v1/observations/${first.id}/comparison/${first.id}`);
    assert.equal(same.status, 200);
    assert.equal(same.json.comparison.meaningful, false);
    assert.ok(same.json.comparison.not_meaningful_reason.length > 0);

    const other = await seedField(app.baseUrl, 'user-a', 'South field');
    const otherObs = await createObservation(app.baseUrl, other.field.id);
    const crossField = await api(app.baseUrl, 'GET', `/api/v1/observations/${first.id}/comparison/${otherObs.id}`);
    assert.equal(crossField.status, 200);
    assert.equal(crossField.json.comparison.meaningful, false);
    assert.ok(crossField.json.comparison.not_meaningful_reason.includes('different fields'));

    assert.equal((await api(app.baseUrl, 'GET', `/api/v1/observations/${first.id}/comparison/${second.id}`, { user: 'user-b' })).status, 404);

    const a1 = await api(app.baseUrl, 'POST', `/api/v1/observations/${first.id}/assess`);
    assert.equal(a1.status, 201);
    assert.equal(a1.json.version, 1);
    const a2 = await api(app.baseUrl, 'POST', `/api/v1/observations/${first.id}/assess`);
    assert.equal(a2.status, 201);
    assert.equal(a2.json.version, 2);
    assert.equal(a2.json.engineVersion, 'vyora-bihar-maize-v1');

    const evolution = await api(app.baseUrl, 'GET', `/api/v1/assessments/${a2.json.id}/evolution`);
    assert.equal(evolution.status, 200);
    assert.equal(evolution.json.previous.id, a1.json.id);
    assert.equal(evolution.json.current.id, a2.json.id);
    assert.equal(evolution.json.current.version, 2);
    assert.equal(evolution.json.evolution.valid, true);
    assert.equal(evolution.json.evolution.meaningful, true);
    assert.equal(evolution.json.evolution.previous_version, 1);
    assert.equal(evolution.json.evolution.current_version, 2);
    assert.equal(evolution.json.evolution.engine_version_changed, false);
    assert.ok(Array.isArray(evolution.json.evolution.hypothesis_changes));
    assert.ok(evolution.json.evolution.cautions.length > 0);

    const firstEvolution = await api(app.baseUrl, 'GET', `/api/v1/assessments/${a1.json.id}/evolution`);
    assert.equal(firstEvolution.status, 200);
    assert.equal(firstEvolution.json.previous, null);
    assert.equal(firstEvolution.json.evolution.meaningful, false);

    assert.equal((await api(app.baseUrl, 'GET', `/api/v1/assessments/${a2.json.id}/evolution`, { user: 'user-b' })).status, 404);

    const history = await api(app.baseUrl, 'GET', `/api/v1/fields/${field.id}/history`);
    assert.ok(history.json.events.some((e) => e.eventType === 'assessment_updated'));
    assert.ok(history.json.events.some((e) => e.eventType === 'assessment_superseded'));
    assert.equal(history.json.assessments.length, 2);
  } finally {
    await app.close();
    fs.rmSync(app.dir, { recursive: true, force: true });
  }
});

test('field intelligence summary aggregates real records and flags missing information', async () => {
  const app = await startLocalServer();
  try {
    const { field } = await seedField(app.baseUrl);
    const empty = await api(app.baseUrl, 'GET', `/api/v1/fields/${field.id}/intelligence`);
    assert.equal(empty.status, 200);
    assert.equal(empty.json.counts.observations, 0);
    assert.equal(empty.json.latestObservation, null);
    assert.ok(empty.json.intelligence.missing_information.some((m) => m.code === 'observations'));
    assert.ok(empty.json.intelligence.missing_information.some((m) => m.code === 'sowing_date') === false);

    const first = await createObservation(app.baseUrl, field.id, {
      recordedAt: '2026-06-20T08:00:00.000Z',
      cropStage: 'V4_V6',
      symptoms: ['lower_leaf_yellowing', 'patchy_stunting'],
      standingWater: true
    });
    await api(app.baseUrl, 'POST', `/api/v1/observations/${first.id}/assess`);
    const second = await createObservation(app.baseUrl, field.id, {
      recordedAt: '2026-06-24T08:00:00.000Z',
      cropStage: 'V8_V12',
      symptoms: ['lower_leaf_yellowing', 'wilting_wet_soil'],
      standingWater: false
    });
    await api(app.baseUrl, 'POST', `/api/v1/fields/${field.id}/crop-stages`, {
      body: { stage: 'tasseling', observedOn: '2026-07-20' }
    });
    await api(app.baseUrl, 'POST', `/api/v1/fields/${field.id}/interventions`, {
      body: { type: 'drainage', date: '2026-06-21', description: 'Opened drain' }
    });
    await api(app.baseUrl, 'POST', `/api/v1/fields/${field.id}/follow-ups`, {
      body: { reason: 'Recheck field', dueDate: '2020-01-01', observationId: second.id }
    });

    const summary = await api(app.baseUrl, 'GET', `/api/v1/fields/${field.id}/intelligence`);
    assert.equal(summary.status, 200);
    assert.equal(summary.json.counts.observations, 2);
    assert.equal(summary.json.counts.assessments, 1);
    assert.equal(summary.json.counts.interventions, 1);
    assert.equal(summary.json.counts.overdueFollowUps, 1);
    assert.equal(summary.json.latestObservation.id, second.id);
    assert.equal(summary.json.latestAssessment, null);
    assert.equal(summary.json.cropCycle.currentStage.stage, 'tasseling');
    assert.ok(summary.json.pendingFollowUps.some((f) => f.isOverdue));
    assert.ok(summary.json.known.some((k) => k.code === 'latest_observation' && k.provenance === 'observed'));
    const codes = summary.json.intelligence.changes.map((c) => c.code);
    assert.ok(codes.includes('new_symptoms'));
    assert.ok(codes.includes('symptoms_no_longer_reported'));
    assert.ok(codes.includes('standing_water_no_longer_reported'));
    assert.ok(codes.includes('follow_ups_overdue'));
    assert.ok(codes.includes('interventions_recorded'));
    assert.ok(summary.json.intelligence.missing_information.some((m) => m.code === 'harvest_date'));
    assert.ok(summary.json.intelligence.missing_information.some((m) => m.code === 'soil_lab'));
    assert.ok(summary.json.intelligence.cautions.some((c) => c.includes('not establish that an intervention caused')));
  } finally {
    await app.close();
    fs.rmSync(app.dir, { recursive: true, force: true });
  }
});

test('Blood runtime failures return structured 502 for comparison, evolution and intelligence; write failures roll back', async () => {
  const fail = () => { throw new BloodRuntimeError('Blood binary crashed'); };
  const app = await startLocalServer({
    runBloodComparison: fail,
    runBloodEvolution: fail,
    runBloodIntelligence: fail
  });
  try {
    const { field } = await seedField(app.baseUrl);
    const obsA = await createObservation(app.baseUrl, field.id);
    const obsB = await createObservation(app.baseUrl, field.id);
    const compare = await api(app.baseUrl, 'GET', `/api/v1/observations/${obsA.id}/comparison/${obsB.id}`);
    assert.equal(compare.status, 502);
    assert.equal(compare.json.error.code, 'BLOOD_RUNTIME_ERROR');

    const intelligence = await api(app.baseUrl, 'GET', `/api/v1/fields/${field.id}/intelligence`);
    assert.equal(intelligence.status, 502);
    assert.equal(intelligence.json.error.code, 'BLOOD_RUNTIME_ERROR');

    const evo = await api(app.baseUrl, 'GET', `/api/v1/assessments/00000000-0000-0000-0000-000000000000/evolution`);
    assert.equal(evo.status, 404);
  } finally {
    await app.close();
    fs.rmSync(app.dir, { recursive: true, force: true });
  }

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vyora-m5-write-'));
  const storePath = path.join(dir, 'store.json');
  const store = new FileStore(storePath);
  const app2 = await startLocalServer({ store });
  try {
    const { field } = await seedField(app2.baseUrl);
    const originalWrite = store.write.bind(store);
    let failNext = true;
    store.write = (state) => {
      if (failNext) {
        failNext = false;
        throw new Error('disk full');
      }
      return originalWrite(state);
    };
    const failed = await api(app2.baseUrl, 'POST', `/api/v1/fields/${field.id}/interventions`, {
      body: { type: 'irrigation', date: '2026-06-22', description: 'Watered field' }
    });
    assert.equal(failed.status, 500);
    store.write = originalWrite;
    const list = await api(app2.baseUrl, 'GET', `/api/v1/fields/${field.id}/interventions`);
    assert.equal(list.status, 200);
    assert.equal(list.json.items.length, 0);
    const timeline = await api(app2.baseUrl, 'GET', `/api/v1/fields/${field.id}/timeline?filter=interventions`);
    assert.equal(timeline.json.total, 0);
  } finally {
    await app2.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }

  const app3 = await startLocalServer({ runBloodEvolution: fail });
  try {
    const { field } = await seedField(app3.baseUrl);
    const obs = await createObservation(app3.baseUrl, field.id);
    const a1 = await api(app3.baseUrl, 'POST', `/api/v1/observations/${obs.id}/assess`);
    assert.equal(a1.status, 201);
    const evo = await api(app3.baseUrl, 'GET', `/api/v1/assessments/${a1.json.id}/evolution`);
    assert.equal(evo.status, 502);
    assert.equal(evo.json.error.code, 'BLOOD_RUNTIME_ERROR');
  } finally {
    await app3.close();
    fs.rmSync(app3.dir, { recursive: true, force: true });
  }
});
