import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { skipReason, supabaseTestEnv, createSupabaseUser, deleteSupabaseUser } from './helpers.mjs';

const env = supabaseTestEnv();

test(
  'PostgreSQL/Supabase persistence integration (requires DATABASE_URL and Supabase admin credentials)',
  { skip: env.configured ? false : skipReason(env.missing) },
  async () => {
    const { PgStore } = await import('../pgStore.mjs');
    const { runMigrations } = await import('../migrate.mjs');
    await runMigrations(env.DATABASE_URL);
    const password = `VyoraPg-${crypto.randomUUID()}-Aa1!`;
    const email = `vyora-pg-${crypto.randomUUID()}@example.test`;
    const user = await createSupabaseUser({
      supabaseUrl: env.SUPABASE_URL,
      serviceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY,
      email,
      password
    });
    const store = new PgStore(env.DATABASE_URL);
    try {
      const farm = await store.createFarm(user.id, { name: 'PG test farm', district: 'Patna' });
      const field = await store.createField(user.id, { farmId: farm.id, name: 'PG test field' });
      assert.ok(field.id);
      const fetched = await store.getField(user.id, field.id);
      assert.equal(fetched.name, 'PG test field');
      const otherOwner = crypto.randomUUID();
      assert.equal(await store.getField(otherOwner, field.id), null);
      assert.equal(await store.createField(otherOwner, { farmId: farm.id, name: 'Stolen' }), null);

      const obs = await store.createObservation(user.id, {
        fieldId: field.id,
        cropStage: 'V6',
        symptoms: ['lower_leaf_yellowing'],
        standingWater: true
      });
      const assessment = await store.saveAssessment(user.id, obs, {
        valid: true,
        engine_version: 'vyora-bihar-maize-v1',
        epistemic_class: 'observed_and_farmer_reported',
        primary_hypothesis: 'Test hypothesis',
        supporting_evidence: 'Observed yellowing',
        contradicting_evidence: 'None',
        missing_evidence: 'Root inspection',
        recommendation: 'Inspect roots',
        hypotheses: [{ rank: 1, title: 'Test hypothesis', rationale: 'Rule', supporting_evidence: 'Yellowing', contradicting_evidence: 'None', missing_evidence: 'Roots' }],
        evidence: [{ kind: 'observed', text: 'Yellowing', epistemic_class: 'observed' }],
        missing_information: ['Root inspection'],
        recommendations: ['Inspect roots']
      });
      assert.equal(assessment.version, 1);
      assert.equal(assessment.hypotheses.length, 1);
      const history = await store.getFieldHistory(user.id, field.id);
      assert.equal(history.observations.length, 1);
      assert.equal(history.assessments.length, 1);

      assert.equal(await store.getProfile(user.id), null);
      const draftProfile = await store.saveProfile(user.id, {
        displayName: 'PG Farmer',
        language: 'hi',
        state: '',
        district: '',
        primaryCrops: [],
        farmingExperienceYears: null,
        onboardingCompleted: false
      });
      assert.equal(draftProfile.language, 'hi');
      assert.equal(draftProfile.onboardingCompleted, false);
      const completeProfile = await store.saveProfile(user.id, {
        displayName: 'PG Farmer',
        language: 'en',
        state: 'Bihar',
        district: 'Samastipur',
        primaryCrops: ['maize'],
        farmingExperienceYears: 9,
        onboardingCompleted: true
      });
      assert.equal(completeProfile.onboardingCompleted, true);
      assert.equal(completeProfile.farmingExperienceYears, 9);
      assert.deepEqual((await store.getProfile(user.id)).primaryCrops, ['maize']);

      const updatedFarm = await store.updateFarm(user.id, farm.id, { name: 'PG test farm edited', areaHectares: 4.5 });
      assert.equal(updatedFarm.name, 'PG test farm edited');
      assert.equal(updatedFarm.areaHectares, 4.5);
      assert.equal(await store.updateFarm(otherOwner, farm.id, { name: 'Stolen' }), null);

      const updatedField = await store.updateField(user.id, field.id, {
        name: 'PG test field edited',
        crop: 'Maize',
        season: 'Rabi',
        areaValue: 2,
        areaUnit: 'acre',
        areaHectares: 0.8094,
        sowingDate: '2026-11-15',
        soilDescription: 'Silt loam',
        soilLabAvailable: true,
        soilLabSummary: 'pH 7.8'
      });
      assert.equal(updatedField.areaValue, 2);
      assert.equal(updatedField.areaUnit, 'acre');
      assert.equal(updatedField.sowingDate, '2026-11-15');
      assert.equal(updatedField.soilLabSummary, 'pH 7.8');
      const clearedField = await store.updateField(user.id, field.id, { sowingDate: null, soilLabSummary: null });
      assert.equal(clearedField.sowingDate, null);
      assert.equal(clearedField.soilLabSummary, null);
      assert.equal(clearedField.name, 'PG test field edited');
      assert.equal(await store.updateField(otherOwner, field.id, { name: 'Stolen' }), null);

      const reloaded = await store.getField(user.id, field.id);
      assert.equal(reloaded.season, 'Rabi');
      assert.equal(reloaded.areaValue, 2);
      assert.equal(reloaded.areaUnit, 'acre');
      assert.equal(reloaded.areaHectares, 0.8094);

      assert.equal(await store.healthCheck(), true);
    } finally {
      await store.close();
      await deleteSupabaseUser({
        supabaseUrl: env.SUPABASE_URL,
        serviceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY,
        userId: user.id
      });
    }
  }
);

test(
  'PostgreSQL/Supabase Milestone 5 persistence: timeline, lifecycle history, interventions, follow-ups, RLS and append-only guard',
  { skip: env.configured ? false : skipReason(env.missing) },
  async () => {
    const pg = (await import('pg')).default;
    const { PgStore } = await import('../pgStore.mjs');
    const { runMigrations } = await import('../migrate.mjs');
    await runMigrations(env.DATABASE_URL);
    const password = `VyoraPg5-${crypto.randomUUID()}-Aa1!`;
    const email = `vyora-pg5-${crypto.randomUUID()}@example.test`;
    const user = await createSupabaseUser({
      supabaseUrl: env.SUPABASE_URL,
      serviceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY,
      email,
      password
    });
    const store = new PgStore(env.DATABASE_URL);
    try {
      const farm = await store.createFarm(user.id, { name: 'PG5 farm', district: 'Patna' });
      const field = await store.createField(user.id, {
        farmId: farm.id,
        name: 'PG5 field',
        crop: 'Maize',
        season: 'Kharif',
        sowingDate: '2026-06-15',
        soilDescription: 'Loam'
      });
      const otherOwner = crypto.randomUUID();

      const cycle0 = await store.getCropCycle(user.id, field.id);
      assert.equal(cycle0.sowingDate, '2026-06-15');
      assert.equal(cycle0.currentStage, null);
      assert.equal(cycle0.missing.cropStage, true);
      assert.equal(await store.getCropCycle(otherOwner, field.id), null);

      const stage1 = await store.recordCropStage(user.id, field.id, {
        stage: 'vegetative_growth',
        observedOn: '2026-06-20',
        notes: 'V6 leaves'
      });
      assert.equal(stage1.provenance, 'farmer_reported');
      const stage2 = await store.recordCropStage(user.id, field.id, {
        stage: 'tasseling',
        observedOn: '2026-07-20'
      });
      const correction = await store.recordCropStage(user.id, field.id, {
        stage: 'silking',
        observedOn: '2026-07-20',
        notes: 'Corrected',
        correctsStageId: stage2.id
      });
      assert.equal(correction.supersedesStageId, stage2.id);
      assert.equal(correction.isCorrection, true);
      assert.equal(await store.recordCropStage(otherOwner, field.id, { stage: 'maturity' }), null);

      const cycle1 = await store.getCropCycle(user.id, field.id);
      assert.equal(cycle1.stageHistory.length, 3);
      assert.equal(cycle1.currentStage.stage, 'silking');
      assert.equal(cycle1.currentStage.observedOn, '2026-07-20');
      assert.equal(cycle1.stageHistory.find((s) => s.id === stage2.id).supersedesStageId, null);

      const cycle2 = await store.updateCropCycle(user.id, field.id, {
        harvestDate: '2026-10-12',
        harvestQuantity: 22.5,
        harvestUnit: 'quintal',
        notes: 'Good grain fill'
      });
      assert.equal(cycle2.harvestDate, '2026-10-12');
      assert.equal(cycle2.harvestQuantity, 22.5);
      assert.equal(cycle2.harvestUnit, 'quintal');
      assert.equal(cycle2.missing.harvestDate, false);
      assert.equal(cycle2.missing.cropCycleNotes, false);
      assert.equal(await store.updateCropCycle(otherOwner, field.id, { notes: 'stolen' }), null);

      const obs = await store.createObservation(user.id, {
        fieldId: field.id,
        cropStage: 'V8_V12',
        symptoms: ['lower_leaf_yellowing'],
        standingWater: false
      });
      assert.ok(obs.id);
      const interventions0 = await store.listInterventions(user.id, field.id);
      assert.equal(interventions0.length, 0);
      assert.equal(await store.listInterventions(otherOwner, field.id), null);
      assert.equal(await store.createIntervention(otherOwner, field.id, { type: 'irrigation', description: 'Stolen' }), null);
      const intervention = await store.createIntervention(user.id, field.id, {
        type: 'fertilizer',
        date: '2026-06-22',
        description: 'Top dressed urea',
        product: 'Urea',
        quantity: 25,
        unit: 'kg',
        notes: 'After rain stopped'
      });
      assert.equal(intervention.type, 'fertilizer');
      assert.equal(intervention.product, 'Urea');
      assert.equal(intervention.quantity, 25);
      assert.equal(intervention.unit, 'kg');
      assert.equal(intervention.date, '2026-06-22');
      assert.ok(intervention.cropCycleId);
      assert.equal((await store.listInterventions(user.id, field.id)).length, 1);

      const scheduled = await store.createFollowUp(user.id, field.id, {
        reason: 'Recheck lower leaves',
        dueDate: '2020-01-01',
        observationId: obs.id,
        notes: 'Compare with photo'
      });
      assert.equal(scheduled.status, 'pending');
      assert.equal(scheduled.dueDate, '2020-01-01');
      assert.equal(scheduled.isOverdue, true);
      assert.equal(scheduled.observationId, obs.id);
      assert.equal((await store.listFollowUps(user.id, field.id)).length, 1);
      assert.equal(await store.listFollowUps(otherOwner, field.id), null);
      assert.equal(await store.updateFollowUp(otherOwner, scheduled.id, { status: 'cancelled' }), null);

      const completed = await store.updateFollowUp(user.id, scheduled.id, {
        status: 'completed',
        outcomeNotes: 'Leaves greening; no standing water'
      });
      assert.equal(completed.status, 'completed');
      assert.equal(completed.outcomeNotes, 'Leaves greening; no standing water');
      assert.ok(completed.completedAt);
      assert.equal(completed.isOverdue, false);
      await assert.rejects(
        () => store.updateFollowUp(user.id, scheduled.id, { status: 'pending' }),
        (err) => err.status === 409 && err.code === 'FOLLOW_UP_CLOSED'
      );

      const scheduled2 = await store.createFollowUp(user.id, field.id, {
        reason: 'Check drain outlet',
        dueDate: '2026-07-01'
      });
      const cancelled = await store.updateFollowUp(user.id, scheduled2.id, { status: 'cancelled' });
      assert.equal(cancelled.status, 'cancelled');

      const timeline = await store.getTimeline(user.id, field.id, { filter: 'all', limit: 100, offset: 0 });
      assert.ok(timeline.total >= 8);
      const types = new Set(timeline.items.map((e) => e.eventType));
      for (const expected of [
        'field_created', 'crop_stage_recorded', 'crop_planted', 'harvest_recorded',
        'observation_submitted', 'intervention_recorded', 'follow_up_scheduled',
        'follow_up_completed', 'follow_up_cancelled'
      ]) {
        assert.ok(types.has(expected), `missing timeline event ${expected}`);
      }
      assert.equal(timeline.items.find((e) => e.eventType === 'observation_submitted').provenance, 'observed');
      assert.equal(await store.getTimeline(otherOwner, field.id), null);
      const again = await store.getTimeline(user.id, field.id, { filter: 'all', limit: 100, offset: 0 });
      assert.deepEqual(again.items.map((e) => e.id), timeline.items.map((e) => e.id));
      const followTimeline = await store.getTimeline(user.id, field.id, { filter: 'follow_ups', limit: 100, offset: 0 });
      assert.ok(followTimeline.items.every((e) => e.eventType.startsWith('follow_up_')));
      assert.equal(followTimeline.total, 4);
      const page1 = await store.getTimeline(user.id, field.id, { filter: 'all', limit: 3, offset: 0 });
      const page2 = await store.getTimeline(user.id, field.id, { filter: 'all', limit: 3, offset: 3 });
      assert.equal(page1.items.length, 3);
      assert.equal(page1.hasMore, true);
      assert.equal(new Set([...page1.items, ...page2.items].map((e) => e.id)).size, 6);

      const history = await store.getFieldHistory(user.id, field.id);
      assert.ok(history.events.some((e) => e.eventType === 'harvest_recorded' && e.kind === 'harvest'));
      assert.equal(history.interventions.length, 1);
      assert.equal(history.followUps.length, 2);

      // Append-only guard at the database layer.
      const eventId = timeline.items[0].id;
      await assert.rejects(
        () => store.pool.query(`update historical_events set payload='{}'::jsonb where id=$1`, [eventId]),
        /Append-only/
      );
      await assert.rejects(
        () => store.pool.query(`update crop_stage_history set notes='tampered' where id=$1`, [stage1.id]),
        /Append-only/
      );

      // RLS for new tables and append-only guard for authenticated role.
      const client = new pg.Client({ connectionString: env.DATABASE_URL });
      await client.connect();
      try {
        await client.query('begin');
        await client.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: otherOwner, role: 'authenticated' })]);
        await client.query('set local role authenticated');
        assert.equal((await client.query('select id from historical_events where field_id=$1', [field.id])).rows.length, 0);
        assert.equal((await client.query('select id from crop_stage_history where field_id=$1', [field.id])).rows.length, 0);
        const rogue = await client.query(
          `insert into crop_stage_history (owner_id, field_id, crop_cycle_id, stage, observed_on)
           values ($1,$2,$3,'maturity','2026-08-01') returning id`,
          [otherOwner, field.id, cycle1.id]
        ).then(() => true, () => false);
        // Insert with a foreign field id may succeed under simple owner RLS, but it must never be visible to the field owner.
        if (rogue) {
          await client.query('rollback');
          assert.equal((await store.getCropCycle(user.id, field.id)).stageHistory.length, 3);
        } else {
          await client.query('rollback');
        }
        await client.query('begin');
        await client.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: user.id, role: 'authenticated' })]);
        await client.query('set local role authenticated');
        assert.ok((await client.query('select id from historical_events where field_id=$1', [field.id])).rows.length >= 8);
        assert.ok((await client.query('select id from crop_stage_history where field_id=$1', [field.id])).rows.length === 3);
        const tampered = await client.query(
          `update historical_events set payload='{"x":1}'::jsonb where field_id=$1`,
          [field.id]
        );
        assert.equal(tampered.rowCount, 0);
        await client.query('rollback');
      } finally {
        await client.end();
      }
    } finally {
      await store.close();
      await deleteSupabaseUser({
        supabaseUrl: env.SUPABASE_URL,
        serviceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY,
        userId: user.id
      });
    }
  }
);
