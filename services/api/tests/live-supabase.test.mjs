import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import pg from 'pg';
import { resolveConfig } from '../config.mjs';
import { runMigrations } from '../migrate.mjs';
import { FileStore } from '../fileStore.mjs';
import { LocalFileStorage } from '../storage.mjs';
import {
  apiRequest,
  createSupabaseUser,
  deleteSupabaseUser,
  skipReason,
  startServer,
  supabaseRefresh,
  supabaseSignIn,
  supabaseTestEnv
} from './helpers.mjs';

const PNGS = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=',
  'base64'
);

test('live Supabase integration: auth, PostgreSQL persistence, RLS, private storage, and failure states', async (t) => {
  const env = supabaseTestEnv();
  if (!env.configured) {
    t.skip(skipReason(env.missing));
    return;
  }
  const { DATABASE_URL, SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY } = env;

  await runMigrations(DATABASE_URL);

  const password = `VyoraTest-${crypto.randomUUID()}-Aa1!`;
  const emailA = `vyora-a-${crypto.randomUUID()}@example.test`;
  const emailB = `vyora-b-${crypto.randomUUID()}@example.test`;
  const userA = await createSupabaseUser({ supabaseUrl: SUPABASE_URL, serviceRoleKey: SUPABASE_SERVICE_ROLE_KEY, email: emailA, password });
  const userB = await createSupabaseUser({ supabaseUrl: SUPABASE_URL, serviceRoleKey: SUPABASE_SERVICE_ROLE_KEY, email: emailB, password });

  const baseEnv = {
    NODE_ENV: 'production',
    DATABASE_URL,
    VYORA_AUTH_MODE: 'supabase',
    SUPABASE_URL,
    SUPABASE_ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY,
    SUPABASE_STORAGE_BUCKET: 'field-photos'
  };

  const config = resolveConfig(baseEnv);
  assert.equal(config.production, true);
  const server = await startServer({ config });
  const tokenA = (await supabaseSignIn({ supabaseUrl: SUPABASE_URL, anonKey: SUPABASE_ANON_KEY, email: emailA, password })).access_token;
  const sessionB = await supabaseSignIn({ supabaseUrl: SUPABASE_URL, anonKey: SUPABASE_ANON_KEY, email: emailB, password });

  let farm;
  let field;
  let observation;
  let assessment;
  let photo;

  try {
    await t.test('health check reports real Postgres, Supabase auth, and Supabase storage', async () => {
      const res = await apiRequest(server.baseUrl, 'GET', '/health');
      assert.equal(res.status, 200);
      assert.equal(res.json.ok, true);
      assert.equal(res.json.service, 'vyora-api');
      assert.equal(res.json.database, 'ok');
      assert.equal(res.json.storage, 'supabase');
      assert.equal(res.json.auth, 'supabase');
      assert.equal(typeof res.json.databaseTls?.encrypted, 'boolean');
      assert.equal(typeof res.json.databaseTls?.authorized, 'boolean');
    });

    await t.test('authentication rejects missing, malformed, and invalid tokens', async () => {
      const missing = await apiRequest(server.baseUrl, 'GET', '/api/v1/farms');
      assert.equal(missing.status, 401);
      assert.equal(missing.json.error.code, 'AUTH_REQUIRED');

      const malformed = await apiRequest(server.baseUrl, 'GET', '/api/v1/farms', { headers: { authorization: 'Token abc' } });
      assert.equal(malformed.status, 401);
      assert.equal(malformed.json.error.code, 'AUTH_REQUIRED');

      const invalid = await apiRequest(server.baseUrl, 'GET', '/api/v1/farms', { token: 'not-a-valid-jwt' });
      assert.equal(invalid.status, 401);
      assert.equal(invalid.json.error.code, 'INVALID_TOKEN');

      const anonToken = await apiRequest(server.baseUrl, 'GET', '/api/v1/farms', { token: SUPABASE_ANON_KEY });
      assert.equal(anonToken.status, 401);
      assert.equal(anonToken.json.error.code, 'INVALID_TOKEN');
    });

    await t.test('valid Supabase token derives owner identity and client identity headers/body are ignored', async () => {
      const res = await apiRequest(server.baseUrl, 'POST', '/api/v1/farms', {
        token: tokenA,
        headers: { 'x-user-id': userB.id, 'x-test-user': userB.id },
        body: { name: 'Live Supabase Farm', district: 'Patna', ownerId: userB.id }
      });
      assert.equal(res.status, 201);
      assert.equal(res.json.ownerId, userA.id);
      farm = res.json;

      const list = await apiRequest(server.baseUrl, 'GET', '/api/v1/farms', { token: tokenA });
      assert.equal(list.status, 200);
      assert.equal(list.json.items.some((f) => f.id === farm.id), true);
      assert.equal(list.json.items.every((f) => f.ownerId === userA.id), true);
    });

    await t.test('farm -> field -> observation -> private photo -> Blood assessment -> history persists in PostgreSQL', async () => {
      const fieldRes = await apiRequest(server.baseUrl, 'POST', '/api/v1/fields', {
        token: tokenA,
        body: { farmId: farm.id, name: 'North Bund Plot', season: 'Kharif', areaHectares: 1.1 }
      });
      assert.equal(fieldRes.status, 201);
      field = fieldRes.json;

      const obsRes = await apiRequest(server.baseUrl, 'POST', '/api/v1/observations', {
        token: tokenA,
        body: {
          fieldId: field.id,
          cropStage: 'V6',
          symptoms: ['lower_leaf_yellowing'],
          standingWater: true,
          standingWaterHours: 30,
          waterContext: 'heavy_rain_poor_drainage',
          notes: 'Live integration observation'
        }
      });
      assert.equal(obsRes.status, 201);
      observation = obsRes.json;

      const upload = await apiRequest(server.baseUrl, 'POST', `/api/v1/observations/${observation.id}/photos`, {
        token: tokenA,
        body: PNGS,
        headers: { 'content-type': 'image/png', 'x-file-name': encodeURIComponent('north-bund.png') }
      });
      assert.equal(upload.status, 201);
      photo = upload.json;
      assert.equal(photo.fileName, 'north-bund.png');
      assert.equal(photo.sizeBytes, PNGS.length);
      assert.ok(photo.url.startsWith(`${SUPABASE_URL}/storage/v1/object/sign/`));
      assert.equal(photo.storagePath, undefined);

      const signed = await fetch(photo.url);
      assert.equal(signed.status, 200);
      assert.equal(signed.headers.get('content-type'), 'image/png');
      assert.deepEqual(Buffer.from(await signed.arrayBuffer()), PNGS);

      // The bucket is private: stripping /sign and the token must not return the object.
      const unsignedUrl = photo.url.replace('/object/sign/', '/object/').split('?')[0];
      const unsigned = await fetch(unsignedUrl);
      assert.notEqual(unsigned.status, 200);

      const assess = await apiRequest(server.baseUrl, 'POST', `/api/v1/observations/${observation.id}/assess`, { token: tokenA });
      assert.equal(assess.status, 201);
      assessment = assess.json;
      assert.equal(assessment.engineVersion, 'vyora-bihar-maize-v1');
      assert.equal(assessment.version, 1);
      assert.equal(assessment.rawResult.engine_version, 'vyora-bihar-maize-v1');
      assert.ok(Array.isArray(assessment.rawResult.root_zone_layers));
      assert.equal(assessment.rawResult.root_zone_layers.length, 4);
      assert.match(assessment.rawResult.root_zone_layers[0].epistemic_warning, /photo/i);
      assert.ok(assessment.hypotheses.length >= 2);
      assert.ok(assessment.evidence.length >= 2);
      assert.ok(assessment.missingInformation.length >= 1);
      assert.ok(assessment.recommendations.length >= 1);

      const fetchedAssessment = await apiRequest(server.baseUrl, 'GET', `/api/v1/assessments/${assessment.id}`, { token: tokenA });
      assert.equal(fetchedAssessment.status, 200);
      assert.equal(fetchedAssessment.json.primaryHypothesis, assessment.primaryHypothesis);
      assert.equal(fetchedAssessment.json.hypotheses.length, assessment.hypotheses.length);

      const followUp = await apiRequest(server.baseUrl, 'POST', `/api/v1/fields/${field.id}/follow-ups`, {
        token: tokenA,
        body: { kind: 'intervention', title: 'Opened outlet', details: 'Cleared eastern bund drain', actionTaken: 'Cleared drain' }
      });
      assert.equal(followUp.status, 201);

      const history = await apiRequest(server.baseUrl, 'GET', `/api/v1/fields/${field.id}/history`, { token: tokenA });
      assert.equal(history.status, 200);
      assert.equal(history.json.observations.length, 1);
      assert.equal(history.json.assessments.length, 1);
      assert.equal(history.json.photographs.length, 1);
      assert.equal(history.json.observations[0].photos.length, 1);
      assert.ok(history.json.observations[0].photos[0].url.startsWith(`${SUPABASE_URL}/storage/v1/object/sign/`));
      assert.equal(history.json.interventions.length, 1);
      assert.ok(history.json.events.some((e) => e.kind === 'assessment'));
      assert.ok(history.json.events.some((e) => e.kind === 'observation'));
    });

    await t.test('assessment versions increment and older assessments stay immutable', async () => {
      const second = await apiRequest(server.baseUrl, 'POST', `/api/v1/observations/${observation.id}/assess`, { token: tokenA });
      assert.equal(second.status, 201);
      assert.equal(second.json.version, 2);
      const first = await apiRequest(server.baseUrl, 'GET', `/api/v1/assessments/${assessment.id}`, { token: tokenA });
      assert.equal(first.status, 200);
      assert.equal(first.json.version, 1);
      assert.notEqual(first.json.id, second.json.id);
    });

    await t.test('Plant Black Box: crop lifecycle, timeline, intervention, follow-up, comparison, evolution and intelligence persist', async () => {
      const tokenB = sessionB.access_token;
      const secondObs = await apiRequest(server.baseUrl, 'POST', '/api/v1/observations', {
        token: tokenA,
        body: {
          fieldId: field.id,
          recordedAt: new Date(new Date(observation.recordedAt).getTime() + 3 * 86400000).toISOString(),
          cropStage: 'V8_V12',
          symptoms: ['lower_leaf_yellowing', 'wilting_wet_soil'],
          standingWater: false,
          soilTestAvailable: false,
          notes: 'Second live observation'
        }
      });
      assert.equal(secondObs.status, 201);
      const secondObsId = secondObs.json.id;
      const secondAssessment = await apiRequest(server.baseUrl, 'POST', `/api/v1/observations/${secondObsId}/assess`, { token: tokenA });
      assert.equal(secondAssessment.status, 201);
      assert.equal(secondAssessment.json.version, 1);

      const cycle0 = await apiRequest(server.baseUrl, 'GET', `/api/v1/fields/${field.id}/crop-cycle`, { token: tokenA });
      assert.equal(cycle0.status, 200);
      assert.equal(cycle0.json.currentStage, null);
      assert.equal(cycle0.json.missing.cropStage, true);
      const planting = await apiRequest(server.baseUrl, 'PATCH', `/api/v1/fields/${field.id}/crop-cycle`, {
        token: tokenA,
        body: { sowingDate: '2026-06-15' }
      });
      assert.equal(planting.status, 200);
      assert.equal(planting.json.sowingDate, '2026-06-15');

      const badStage = await apiRequest(server.baseUrl, 'POST', `/api/v1/fields/${field.id}/crop-stages`, {
        token: tokenA,
        body: { stage: 'flowering' }
      });
      assert.equal(badStage.status, 400);

      const stage1 = await apiRequest(server.baseUrl, 'POST', `/api/v1/fields/${field.id}/crop-stages`, {
        token: tokenA,
        body: { stage: 'vegetative_growth', observedOn: '2026-06-20', notes: 'Six leaves' }
      });
      assert.equal(stage1.status, 201);
      assert.equal(stage1.json.provenance, 'farmer_reported');
      const stage2 = await apiRequest(server.baseUrl, 'POST', `/api/v1/fields/${field.id}/crop-stages`, {
        token: tokenA,
        body: { stage: 'tasseling', observedOn: '2026-07-20' }
      });
      assert.equal(stage2.status, 201);
      const correction = await apiRequest(server.baseUrl, 'POST', `/api/v1/fields/${field.id}/crop-stages`, {
        token: tokenA,
        body: { stage: 'silking', observedOn: '2026-07-20', notes: 'Corrected after closer look', correctsStageId: stage2.json.id }
      });
      assert.equal(correction.status, 201);
      assert.equal(correction.json.supersedesStageId, stage2.json.id);
      assert.equal(correction.json.isCorrection, true);

      const cycle1 = await apiRequest(server.baseUrl, 'GET', `/api/v1/fields/${field.id}/crop-cycle`, { token: tokenA });
      assert.equal(cycle1.json.stageHistory.length, 3);
      assert.equal(cycle1.json.currentStage.stage, 'silking');
      assert.equal(cycle1.json.stageHistory.find((s) => s.id === stage2.json.id).supersedesStageId, null);

      const badHarvest = await apiRequest(server.baseUrl, 'PATCH', `/api/v1/fields/${field.id}/crop-cycle`, {
        token: tokenA,
        body: { harvestDate: '2020-01-01' }
      });
      assert.equal(badHarvest.status, 400);
      const cycle2 = await apiRequest(server.baseUrl, 'PATCH', `/api/v1/fields/${field.id}/crop-cycle`, {
        token: tokenA,
        body: { harvestDate: '2026-10-12', harvestQuantity: 22.5, harvestUnit: 'quintal', notes: 'Good grain fill' }
      });
      assert.equal(cycle2.status, 200);
      assert.equal(cycle2.json.harvestDate, '2026-10-12');
      assert.equal(cycle2.json.harvestQuantity, 22.5);
      assert.equal(cycle2.json.missing.harvestDate, false);

      const badInt = await apiRequest(server.baseUrl, 'POST', `/api/v1/fields/${field.id}/interventions`, {
        token: tokenA,
        body: { type: 'chemical_spray', description: 'Not allowed' }
      });
      assert.equal(badInt.status, 400);
      const intervention = await apiRequest(server.baseUrl, 'POST', `/api/v1/fields/${field.id}/interventions`, {
        token: tokenA,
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
      assert.equal(intervention.json.type, 'fertilizer');
      assert.equal(intervention.json.product, 'Urea');
      assert.equal(intervention.json.quantity, 25);
      assert.equal(intervention.json.provenance, 'farmer_reported');
      const intList = await apiRequest(server.baseUrl, 'GET', `/api/v1/fields/${field.id}/interventions`, { token: tokenA });
      assert.ok(intList.json.items.some((i) => i.id === intervention.json.id));

      const scheduled = await apiRequest(server.baseUrl, 'POST', `/api/v1/fields/${field.id}/follow-ups`, {
        token: tokenA,
        body: { reason: 'Recheck lower leaves', dueDate: '2020-01-01', observationId: observation.id, notes: 'Compare with photo' }
      });
      assert.equal(scheduled.status, 201);
      assert.equal(scheduled.json.status, 'pending');
      assert.equal(scheduled.json.isOverdue, true);
      const completed = await apiRequest(server.baseUrl, 'PATCH', `/api/v1/follow-ups/${scheduled.json.id}`, {
        token: tokenA,
        body: { status: 'completed', outcomeNotes: 'Leaves greening; no standing water' }
      });
      assert.equal(completed.status, 200);
      assert.equal(completed.json.status, 'completed');
      assert.equal(completed.json.outcomeNotes, 'Leaves greening; no standing water');
      assert.ok(completed.json.completedAt);
      const reopen = await apiRequest(server.baseUrl, 'PATCH', `/api/v1/follow-ups/${scheduled.json.id}`, {
        token: tokenA,
        body: { status: 'pending' }
      });
      assert.equal(reopen.status, 409);
      assert.equal(reopen.json.error.code, 'FOLLOW_UP_CLOSED');
      const scheduled2 = await apiRequest(server.baseUrl, 'POST', `/api/v1/fields/${field.id}/follow-ups`, {
        token: tokenA,
        body: { reason: 'Check drain outlet', dueDate: '2026-07-01' }
      });
      const cancelled = await apiRequest(server.baseUrl, 'PATCH', `/api/v1/follow-ups/${scheduled2.json.id}`, {
        token: tokenA,
        body: { status: 'cancelled' }
      });
      assert.equal(cancelled.json.status, 'cancelled');

      const timeline = await apiRequest(server.baseUrl, 'GET', `/api/v1/fields/${field.id}/timeline?filter=all&limit=100`, { token: tokenA });
      assert.equal(timeline.status, 200);
      const types = new Set(timeline.json.items.map((e) => e.eventType));
      for (const expected of [
        'field_created', 'crop_planted', 'crop_stage_recorded', 'observation_submitted',
        'photograph_uploaded', 'assessment_generated', 'assessment_updated', 'assessment_superseded',
        'intervention_recorded', 'follow_up_scheduled', 'follow_up_completed', 'follow_up_cancelled',
        'harvest_recorded', 'field_info_updated'
      ]) {
        assert.ok(types.has(expected), `timeline should include ${expected}`);
      }
      assert.equal(timeline.json.items.find((e) => e.eventType === 'observation_submitted').provenance, 'observed');
      assert.equal(timeline.json.items.find((e) => e.eventType === 'assessment_generated').provenance, 'inferred');
      assert.equal(timeline.json.items.find((e) => e.eventType === 'photograph_uploaded').provenance, 'observed');
      const timelineAgain = await apiRequest(server.baseUrl, 'GET', `/api/v1/fields/${field.id}/timeline?filter=all&limit=100`, { token: tokenA });
      assert.deepEqual(timelineAgain.json.items.map((e) => e.id), timeline.json.items.map((e) => e.id));
      const photoEvent = timeline.json.items.find((e) => e.eventType === 'photograph_uploaded');
      assert.ok(photoEvent.data.url.startsWith(`${SUPABASE_URL}/storage/v1/object/sign/`));
      assert.equal(JSON.stringify(photoEvent.data).includes('storagePath'), false);
      const obsTimeline = await apiRequest(server.baseUrl, 'GET', `/api/v1/fields/${field.id}/timeline?filter=observations&limit=100`, { token: tokenA });
      assert.ok(obsTimeline.json.items.every((e) => e.eventType === 'observation_submitted'));
      assert.equal(obsTimeline.json.total, 2);
      const followTimeline = await apiRequest(server.baseUrl, 'GET', `/api/v1/fields/${field.id}/timeline?filter=follow_ups&limit=100`, { token: tokenA });
      assert.equal(followTimeline.json.total, 4);
      const page1 = await apiRequest(server.baseUrl, 'GET', `/api/v1/fields/${field.id}/timeline?filter=all&limit=3&offset=0`, { token: tokenA });
      const page2 = await apiRequest(server.baseUrl, 'GET', `/api/v1/fields/${field.id}/timeline?filter=all&limit=3&offset=3`, { token: tokenA });
      assert.equal(page1.json.items.length, 3);
      assert.equal(page1.json.hasMore, true);
      assert.equal(new Set([...page1.json.items, ...page2.json.items].map((e) => e.id)).size, 6);
      assert.equal((await apiRequest(server.baseUrl, 'GET', `/api/v1/fields/${field.id}/timeline?filter=unknown`, { token: tokenA })).status, 400);

      const comparison = await apiRequest(
        server.baseUrl,
        'GET',
        `/api/v1/observations/${secondObsId}/comparison/${observation.id}`,
        { token: tokenA }
      );
      assert.equal(comparison.status, 200);
      assert.equal(comparison.json.earlier.id, observation.id);
      assert.equal(comparison.json.later.id, secondObsId);
      assert.equal(comparison.json.comparison.meaningful, true);
      assert.equal(comparison.json.comparison.standing_water_status, 'no_longer_reported');
      const symptomStatuses = Object.fromEntries(comparison.json.comparison.symptom_changes.map((c) => [c.item, c.status]));
      assert.equal(symptomStatuses.lower_leaf_yellowing, 'persistent');
      assert.equal(symptomStatuses.wilting_wet_soil, 'new');
      assert.ok(comparison.json.comparison.missing_information.some((m) => m.provenance === 'missing'));
      const sameCompare = await apiRequest(server.baseUrl, 'GET', `/api/v1/observations/${observation.id}/comparison/${observation.id}`, { token: tokenA });
      assert.equal(sameCompare.status, 200);
      assert.equal(sameCompare.json.comparison.meaningful, false);
      const crossField = await apiRequest(server.baseUrl, 'GET', `/api/v1/observations/${observation.id}/comparison/${secondObsId}x`, { token: tokenA });
      assert.equal(crossField.status, 404);

      const history = await apiRequest(server.baseUrl, 'GET', `/api/v1/fields/${field.id}/history`, { token: tokenA });
      const latestAssessment = history.json.assessments
        .filter((a) => a.observationId === observation.id)
        .sort((a, b) => b.version - a.version)[0];
      const evolution = await apiRequest(server.baseUrl, 'GET', `/api/v1/assessments/${latestAssessment.id}/evolution`, { token: tokenA });
      assert.equal(evolution.status, 200);
      assert.equal(evolution.json.current.version, 2);
      assert.equal(evolution.json.previous.version, 1);
      assert.equal(evolution.json.evolution.meaningful, true);
      assert.equal(evolution.json.evolution.engine_version_changed, false);
      const firstEvolution = await apiRequest(server.baseUrl, 'GET', `/api/v1/assessments/${assessment.id}/evolution`, { token: tokenA });
      assert.equal(firstEvolution.status, 200);
      assert.equal(firstEvolution.json.previous, null);
      assert.equal(firstEvolution.json.evolution.meaningful, false);
      assert.equal((await apiRequest(server.baseUrl, 'GET', `/api/v1/assessments/${latestAssessment.id}/evolution`, { token: tokenB })).status, 404);

      const intelligence = await apiRequest(server.baseUrl, 'GET', `/api/v1/fields/${field.id}/intelligence`, { token: tokenA });
      assert.equal(intelligence.status, 200);
      assert.equal(intelligence.json.counts.observations, 2);
      assert.equal(intelligence.json.counts.assessments, 3);
      assert.equal(intelligence.json.counts.interventions, 2);
      assert.equal(intelligence.json.counts.photographs, 1);
      assert.equal(intelligence.json.counts.pendingFollowUps, 0);
      assert.equal(intelligence.json.latestObservation.id, secondObsId);
      assert.equal(intelligence.json.cropCycle.currentStage.stage, 'silking');
      assert.ok(intelligence.json.known.some((k) => k.code === 'latest_observation' && k.provenance === 'observed'));
      assert.ok(intelligence.json.intelligence.changes.some((c) => c.code === 'harvest_recorded' || c.code === 'interventions_recorded'));
      assert.ok(intelligence.json.intelligence.missing_information.some((m) => m.code === 'soil_lab'));

      // Owner isolation on every new route.
      assert.equal((await apiRequest(server.baseUrl, 'GET', `/api/v1/fields/${field.id}/timeline`, { token: tokenB })).status, 404);
      assert.equal((await apiRequest(server.baseUrl, 'GET', `/api/v1/fields/${field.id}/intelligence`, { token: tokenB })).status, 404);
      assert.equal((await apiRequest(server.baseUrl, 'GET', `/api/v1/fields/${field.id}/crop-cycle`, { token: tokenB })).status, 404);
      assert.equal((await apiRequest(server.baseUrl, 'GET', `/api/v1/fields/${field.id}/interventions`, { token: tokenB })).status, 404);
      assert.equal((await apiRequest(server.baseUrl, 'GET', `/api/v1/fields/${field.id}/follow-ups`, { token: tokenB })).status, 404);
      assert.equal(
        (await apiRequest(server.baseUrl, 'POST', `/api/v1/fields/${field.id}/crop-stages`, { token: tokenB, body: { stage: 'maturity' } })).status,
        404
      );
      assert.equal(
        (await apiRequest(server.baseUrl, 'POST', `/api/v1/fields/${field.id}/interventions`, { token: tokenB, body: { type: 'irrigation', description: 'Stolen' } })).status,
        404
      );
      assert.equal(
        (await apiRequest(server.baseUrl, 'PATCH', `/api/v1/follow-ups/${scheduled2.json.id}`, { token: tokenB, body: { status: 'completed' } })).status,
        404
      );
      assert.equal(
        (await apiRequest(server.baseUrl, 'GET', `/api/v1/observations/${observation.id}/comparison/${secondObsId}`, { token: tokenB })).status,
        404
      );
    });

    await t.test('self-service profile onboarding and farm/field editing persist in PostgreSQL', async () => {
      const initial = await apiRequest(server.baseUrl, 'GET', '/api/v1/profile', { token: tokenA });
      assert.equal(initial.status, 200);
      assert.equal(initial.json.profile, null);

      const draft = await apiRequest(server.baseUrl, 'PUT', '/api/v1/profile', {
        token: tokenA,
        body: { displayName: 'Live Farmer', language: 'hi' }
      });
      assert.equal(draft.status, 200);
      assert.equal(draft.json.profile.onboardingCompleted, false);
      assert.equal(draft.json.profile.language, 'hi');

      const incomplete = await apiRequest(server.baseUrl, 'PUT', '/api/v1/profile', {
        token: tokenA,
        body: { onboardingCompleted: true }
      });
      assert.equal(incomplete.status, 400);
      assert.equal(incomplete.json.error.code, 'PROFILE_INCOMPLETE');

      const completed = await apiRequest(server.baseUrl, 'PUT', '/api/v1/profile', {
        token: tokenA,
        body: {
          state: 'Bihar',
          district: 'Samastipur',
          primaryCrops: ['maize', 'wheat'],
          farmingExperienceYears: 15,
          onboardingCompleted: true
        }
      });
      assert.equal(completed.status, 200);
      assert.equal(completed.json.profile.onboardingCompleted, true);
      assert.equal(completed.json.profile.farmingExperienceYears, 15);
      assert.deepEqual(completed.json.profile.primaryCrops, ['maize', 'wheat']);

      const editedProfile = await apiRequest(server.baseUrl, 'PATCH', '/api/v1/profile', {
        token: tokenA,
        body: { language: 'en', district: 'Begusarai' }
      });
      assert.equal(editedProfile.status, 200);
      assert.equal(editedProfile.json.profile.language, 'en');
      assert.equal(editedProfile.json.profile.district, 'Begusarai');
      assert.equal(editedProfile.json.profile.displayName, 'Live Farmer');
      assert.equal(editedProfile.json.profile.primaryCrops.length, 2);

      const farmEdit = await apiRequest(server.baseUrl, 'PATCH', `/api/v1/farms/${farm.id}`, {
        token: tokenA,
        body: { name: 'Live Supabase Farm Edited', areaHectares: 4.5 }
      });
      assert.equal(farmEdit.status, 200);
      assert.equal(farmEdit.json.name, 'Live Supabase Farm Edited');
      assert.equal(farmEdit.json.district, 'Patna');
      assert.equal(farmEdit.json.areaHectares, 4.5);

      const fieldEdit = await apiRequest(server.baseUrl, 'PATCH', `/api/v1/fields/${field.id}`, {
        token: tokenA,
        body: {
          name: 'North Bund Plot Edited',
          crop: 'Maize',
          season: 'Rabi',
          areaValue: 2,
          areaUnit: 'acre',
          sowingDate: '2026-11-20',
          soilDescription: 'Silt loam with slow drainage',
          soilLabAvailable: true,
          soilLabSummary: 'pH 7.9, Zn 0.5 ppm'
        }
      });
      assert.equal(fieldEdit.status, 200);
      assert.equal(fieldEdit.json.name, 'North Bund Plot Edited');
      assert.equal(fieldEdit.json.season, 'Rabi');
      assert.equal(fieldEdit.json.areaValue, 2);
      assert.equal(fieldEdit.json.areaUnit, 'acre');
      assert.equal(fieldEdit.json.areaHectares, 0.8094);
      assert.equal(fieldEdit.json.sowingDate, '2026-11-20');
      assert.equal(fieldEdit.json.soilLabSummary, 'pH 7.9, Zn 0.5 ppm');

      const clearField = await apiRequest(server.baseUrl, 'PATCH', `/api/v1/fields/${field.id}`, {
        token: tokenA,
        body: { sowingDate: null, soilLabSummary: null }
      });
      assert.equal(clearField.status, 200);
      assert.equal(clearField.json.sowingDate, null);
      assert.equal(clearField.json.soilLabSummary, null);
      assert.equal(clearField.json.name, 'North Bund Plot Edited');
      assert.equal(clearField.json.areaUnit, 'acre');

      const extra = await apiRequest(server.baseUrl, 'POST', '/api/v1/fields', {
        token: tokenA,
        body: {
          farmId: farm.id,
          name: 'Crop cycle test plot',
          crop: 'Maize',
          season: 'Kharif',
          areaValue: 1.25,
          areaUnit: 'hectare',
          sowingDate: '2026-06-20'
        }
      });
      assert.equal(extra.status, 201);
      assert.equal(extra.json.sowingDate, '2026-06-20');

      const client = new pg.Client({ connectionString: DATABASE_URL });
      await client.connect();
      try {
        const cycle = await client.query(
          'select sowing_date, crop, season from crop_cycles where field_id = $1 and owner_id = $2',
          [extra.json.id, userA.id]
        );
        assert.equal(cycle.rows.length, 1);
        assert.equal(cycle.rows[0].crop, 'Maize');
        assert.equal(cycle.rows[0].season, 'Kharif');
        assert.equal(new Date(cycle.rows[0].sowing_date).toISOString().slice(0, 10), '2026-06-20');

        // RLS isolation for the new profiles table.
        await client.query('begin');
        await client.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: userB.id, role: 'authenticated' })]);
        await client.query('set local role authenticated');
        const asB = await client.query('select user_id from profiles where user_id = $1', [userA.id]);
        assert.equal(asB.rows.length, 0);
        await client.query('rollback');

        await client.query('begin');
        await client.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: userA.id, role: 'authenticated' })]);
        await client.query('set local role authenticated');
        const asA = await client.query('select user_id, onboarding_completed, primary_crops from profiles where user_id = $1', [userA.id]);
        assert.equal(asA.rows.length, 1);
        assert.equal(asA.rows[0].onboarding_completed, true);
        assert.ok(Array.isArray(asA.rows[0].primary_crops));
        await client.query('rollback');
      } finally {
        await client.end();
      }
    });

    await t.test('user B cannot access user A records or photographs', async () => {
      const tokenB = sessionB.access_token;
      assert.equal((await apiRequest(server.baseUrl, 'GET', '/api/v1/farms', { token: tokenB })).json.total, 0);
      assert.equal((await apiRequest(server.baseUrl, 'GET', '/api/v1/profile', { token: tokenB })).json.profile, null);
      assert.equal(
        (await apiRequest(server.baseUrl, 'PATCH', `/api/v1/farms/${farm.id}`, { token: tokenB, body: { name: 'Stolen Farm' } })).status,
        404
      );
      assert.equal(
        (await apiRequest(server.baseUrl, 'PATCH', `/api/v1/fields/${field.id}`, { token: tokenB, body: { name: 'Stolen Field' } })).status,
        404
      );
      assert.equal((await apiRequest(server.baseUrl, 'GET', `/api/v1/fields/${field.id}`, { token: tokenB })).status, 404);
      assert.equal((await apiRequest(server.baseUrl, 'GET', `/api/v1/fields/${field.id}/history`, { token: tokenB })).status, 404);
      assert.equal((await apiRequest(server.baseUrl, 'GET', `/api/v1/assessments/${assessment.id}`, { token: tokenB })).status, 404);
      assert.equal((await apiRequest(server.baseUrl, 'GET', `/api/v1/photographs/${photo.id}/url`, { token: tokenB })).status, 404);
      assert.equal((await apiRequest(server.baseUrl, 'GET', `/api/v1/observations/${observation.id}/photos`, { token: tokenB })).status, 404);
      const upload = await apiRequest(server.baseUrl, 'POST', `/api/v1/observations/${observation.id}/photos`, {
        token: tokenB,
        body: PNGS,
        headers: { 'content-type': 'image/png' }
      });
      assert.equal(upload.status, 404);
      const fieldInA = await apiRequest(server.baseUrl, 'POST', '/api/v1/fields', {
        token: tokenB,
        body: { farmId: farm.id, name: 'Stolen field' }
      });
      assert.equal(fieldInA.status, 404);
    });

    await t.test('photo upload validation rejects wrong types, empty files, and oversized files', async () => {
      const wrongType = await apiRequest(server.baseUrl, 'POST', `/api/v1/observations/${observation.id}/photos`, {
        token: tokenA,
        body: Buffer.from('GIF89a'),
        headers: { 'content-type': 'image/gif' }
      });
      assert.equal(wrongType.status, 415);
      assert.equal(wrongType.json.error.code, 'UNSUPPORTED_MEDIA_TYPE');

      const empty = await apiRequest(server.baseUrl, 'POST', `/api/v1/observations/${observation.id}/photos`, {
        token: tokenA,
        body: Buffer.alloc(0),
        headers: { 'content-type': 'image/png' }
      });
      assert.equal(empty.status, 400);

      const oversized = await apiRequest(server.baseUrl, 'POST', `/api/v1/observations/${observation.id}/photos`, {
        token: tokenA,
        body: Buffer.alloc(5 * 1024 * 1024 + 1, 1),
        headers: { 'content-type': 'image/png' }
      });
      assert.equal(oversized.status, 413);
      assert.equal(oversized.json.error.code, 'PHOTO_TOO_LARGE');
    });

    await t.test('RLS policies isolate rows for the authenticated Postgres role', async () => {
      const client = new pg.Client({ connectionString: DATABASE_URL });
      await client.connect();
      try {
        await client.query('begin');
        await client.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: userB.id, role: 'authenticated' })]);
        await client.query('set local role authenticated');
        const asB = await client.query('select id from farms where id = $1', [farm.id]);
        assert.equal(asB.rows.length, 0);
        await client.query('rollback');

        await client.query('begin');
        await client.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: userA.id, role: 'authenticated' })]);
        await client.query('set local role authenticated');
        const asA = await client.query('select id from farms where id = $1', [farm.id]);
        assert.equal(asA.rows.length, 1);
        await client.query('rollback');
      } finally {
        await client.end();
      }
    });

    await t.test('records and photographs persist across a fresh server process with the same database', async () => {
      const restarted = await startServer({ config });
      try {
        const history = await apiRequest(restarted.baseUrl, 'GET', `/api/v1/fields/${field.id}/history`, { token: tokenA });
        assert.equal(history.status, 200);
        const profile = await apiRequest(restarted.baseUrl, 'GET', '/api/v1/profile', { token: tokenA });
        assert.equal(profile.json.profile.onboardingCompleted, true);
        assert.equal(profile.json.profile.district, 'Begusarai');
        const persistedField = await apiRequest(restarted.baseUrl, 'GET', `/api/v1/fields/${field.id}`, { token: tokenA });
        assert.equal(persistedField.json.name, 'North Bund Plot Edited');
        assert.equal(persistedField.json.areaUnit, 'acre');
        assert.equal(persistedField.json.areaHectares, 0.8094);
        assert.equal(persistedField.json.sowingDate, null);
        assert.equal(history.json.assessments.length, 3);
        assert.equal(history.json.photographs.length, 1);
        assert.equal(history.json.observations[0].id, observation.id);
        const freshUrl = await apiRequest(restarted.baseUrl, 'GET', `/api/v1/photographs/${photo.id}/url`, { token: tokenA });
        assert.equal(freshUrl.status, 200);
        const signed = await fetch(freshUrl.json.url);
        assert.equal(signed.status, 200);
      } finally {
        await restarted.close();
      }
    });

    await t.test('stable pagination and history ordering', async () => {
      const temp = await startServer({ config });
      try {
        for (const name of ['Order Farm 1', 'Order Farm 2', 'Order Farm 3']) {
          const res = await apiRequest(temp.baseUrl, 'POST', '/api/v1/farms', { token: tokenA, body: { name, district: 'Patna' } });
          assert.equal(res.status, 201);
        }
        const page1 = await apiRequest(temp.baseUrl, 'GET', '/api/v1/farms?limit=2&offset=0', { token: tokenA });
        const page2 = await apiRequest(temp.baseUrl, 'GET', '/api/v1/farms?limit=2&offset=2', { token: tokenA });
        assert.equal(page1.json.items.length, 2);
        assert.equal(page2.json.total, page1.json.total);
        const ids1 = page1.json.items.map((f) => f.id);
        const ids2 = page2.json.items.map((f) => f.id);
        assert.equal(ids1.filter((id) => ids2.includes(id)).length, 0);
        const repeat = await apiRequest(temp.baseUrl, 'GET', '/api/v1/farms?limit=2&offset=0', { token: tokenA });
        assert.deepEqual(repeat.json.items.map((f) => f.id), ids1);
      } finally {
        await temp.close();
      }
    });

    await t.test('session refresh works and logout revokes refresh tokens', async () => {
      const refreshed = await supabaseRefresh({
        supabaseUrl: SUPABASE_URL,
        anonKey: SUPABASE_ANON_KEY,
        refreshToken: sessionB.refresh_token
      });
      assert.equal(refreshed.status, 200);
      const newToken = refreshed.body.access_token;
      assert.ok(newToken);
      const farms = await apiRequest(server.baseUrl, 'GET', '/api/v1/farms', { token: newToken });
      assert.equal(farms.status, 200);

      const logout = await fetch(`${SUPABASE_URL}/auth/v1/logout`, {
        method: 'POST',
        headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${newToken}` }
      });
      assert.ok(logout.status < 300);
      const afterLogout = await supabaseRefresh({
        supabaseUrl: SUPABASE_URL,
        anonKey: SUPABASE_ANON_KEY,
        refreshToken: refreshed.body.refresh_token || sessionB.refresh_token
      });
      assert.notEqual(afterLogout.status, 200);
    });

    await t.test('database unavailable returns 503 health and 503 API errors', async () => {
      const badConfig = { ...config, databaseUrl: 'postgresql://postgres:postgres@127.0.0.1:1/postgres' };
      const badDb = await startServer({ config: badConfig });
      try {
        const health = await apiRequest(badDb.baseUrl, 'GET', '/health');
        assert.equal(health.status, 503);
        assert.equal(health.json.ok, false);
        assert.equal(health.json.database, 'unavailable');
        const farms = await apiRequest(badDb.baseUrl, 'GET', '/api/v1/farms', { token: tokenA });
        assert.equal(farms.status, 503);
        assert.equal(farms.json.error.code, 'DATABASE_UNAVAILABLE');
      } finally {
        await badDb.close();
      }
    });

    await t.test('auth service unavailable returns 503 AUTH_UNAVAILABLE', async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vyora-auth-down-'));
      const authDownConfig = resolveConfig({
        VYORA_AUTH_MODE: 'supabase',
        SUPABASE_URL: 'http://127.0.0.1:1',
        SUPABASE_ANON_KEY: 'test-anon-key',
        VYORA_STORE_PATH: path.join(dir, 'store.json'),
        VYORA_UPLOAD_DIR: path.join(dir, 'uploads')
      });
      const srv = await startServer({
        config: authDownConfig,
        store: new FileStore(path.join(dir, 'store.json')),
        storage: new LocalFileStorage({ uploadDir: path.join(dir, 'uploads') })
      });
      try {
        const res = await apiRequest(srv.baseUrl, 'GET', '/api/v1/farms', { token: 'some-token' });
        assert.equal(res.status, 503);
        assert.equal(res.json.error.code, 'AUTH_UNAVAILABLE');
      } finally {
        await srv.close();
        fs.rmSync(dir, { recursive: true, force: true });
      }
    });
  } finally {
    await server.close().catch(() => {});
    await deleteSupabaseUser({ supabaseUrl: SUPABASE_URL, serviceRoleKey: SUPABASE_SERVICE_ROLE_KEY, userId: userA.id });
    await deleteSupabaseUser({ supabaseUrl: SUPABASE_URL, serviceRoleKey: SUPABASE_SERVICE_ROLE_KEY, userId: userB.id });
  }
});
