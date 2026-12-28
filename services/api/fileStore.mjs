import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const EMPTY_STATE = () => ({
  schemaVersion: 1,
  farms: [],
  fields: [],
  cropCycles: [],
  cropStageHistory: [],
  observations: [],
  photographs: [],
  assessments: [],
  hypotheses: [],
  evidence: [],
  historicalEvents: [],
  interventions: [],
  followUps: [],
  profiles: []
});

const LEGACY_EVENT_TYPES = {
  field_created: 'field_created',
  observation: 'observation_submitted',
  assessment: 'assessment_generated',
  intervention: 'intervention_recorded',
  follow_up: 'follow_up_scheduled'
};

const PROVENANCE_VALUES = new Set(['observed', 'farmer_reported', 'measured', 'inferred', 'illustrative', 'missing']);
const INTERVENTION_TYPES = new Set(['irrigation', 'drainage', 'fertilizer', 'crop_protection', 'weeding', 'other']);

function nowIso() {
  return new Date().toISOString();
}

function todayUtcDate() {
  return new Date().toISOString().slice(0, 10);
}

function isOverdue(followUp, now = new Date()) {
  if (followUp.status !== 'pending' || !followUp.dueDate) return false;
  return followUp.dueDate < now.toISOString().slice(0, 10);
}

export class FileStore {
  constructor(filePath) {
    this.type = 'file';
    this.filePath = filePath;
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    if (!fs.existsSync(filePath)) {
      this.write(EMPTY_STATE());
    }
  }

  read() {
    const state = JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
    for (const key of ['photographs', 'profiles', 'cropCycles', 'cropStageHistory', 'historicalEvents', 'interventions', 'followUps', 'assessments', 'observations', 'hypotheses', 'evidence', 'fields', 'farms']) {
      if (!Array.isArray(state[key])) state[key] = [];
    }
    for (const event of state.historicalEvents) {
      if (!event.eventType) event.eventType = LEGACY_EVENT_TYPES[event.kind] || 'field_info_updated';
      if (!event.createdAt) event.createdAt = event.recordedAt;
      if (!event.provenance || !PROVENANCE_VALUES.has(event.provenance)) {
        event.provenance = event.kind === 'observation' || event.kind === 'photograph'
          ? 'observed'
          : event.kind === 'assessment'
            ? 'inferred'
            : 'farmer_reported';
      }
      if (!Object.prototype.hasOwnProperty.call(event, 'sourceRecordId')) {
        event.sourceRecordId = event.entityId || null;
      }
    }
    return state;
  }

  async healthCheck() {
    return true;
  }

  write(state) {
    const tmp = `${this.filePath}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
    fs.renameSync(tmp, this.filePath);
  }

  pushEvent(state, { ownerId, fieldId, recordedAt, kind, eventType, sourceRecordId, provenance, payload, createdAt }) {
    const when = createdAt || nowIso();
    const event = {
      id: crypto.randomUUID(),
      ownerId,
      fieldId,
      recordedAt: recordedAt || when,
      createdAt: when,
      kind,
      eventType,
      sourceRecordId: sourceRecordId || null,
      provenance: PROVENANCE_VALUES.has(provenance) ? provenance : 'farmer_reported',
      payload: payload || {},
      entityId: sourceRecordId || null
    };
    state.historicalEvents.push(event);
    return event;
  }

  getProfile(ownerId) {
    return this.read().profiles.find((p) => p.userId === ownerId) || null;
  }

  saveProfile(ownerId, profile) {
    const state = this.read();
    const now = nowIso();
    const existing = state.profiles.find((p) => p.userId === ownerId);
    const saved = {
      userId: ownerId,
      displayName: profile.displayName || '',
      language: profile.language === 'hi' ? 'hi' : 'en',
      state: profile.state || '',
      district: profile.district || '',
      primaryCrops: Array.isArray(profile.primaryCrops) ? profile.primaryCrops : [],
      farmingExperienceYears: profile.farmingExperienceYears ?? null,
      onboardingCompleted: Boolean(profile.onboardingCompleted),
      createdAt: existing?.createdAt || now,
      updatedAt: now
    };
    if (existing) Object.assign(existing, saved);
    else state.profiles.push(saved);
    this.write(state);
    return saved;
  }

  createFarm(ownerId, input) {
    const state = this.read();
    const farm = {
      id: crypto.randomUUID(),
      ownerId,
      name: input.name,
      district: input.district,
      state: input.state || 'Bihar',
      areaHectares: input.areaHectares ?? null,
      createdAt: nowIso()
    };
    state.farms.push(farm);
    this.write(state);
    return farm;
  }

  updateFarm(ownerId, farmId, input) {
    const state = this.read();
    const farm = state.farms.find((f) => f.id === farmId && f.ownerId === ownerId);
    if (!farm) return null;
    if (input.name !== undefined) farm.name = input.name;
    if (input.district !== undefined) farm.district = input.district;
    if (input.state !== undefined) farm.state = input.state;
    if (Object.prototype.hasOwnProperty.call(input, 'areaHectares')) farm.areaHectares = input.areaHectares ?? null;
    this.write(state);
    return farm;
  }

  listFarms(ownerId) {
    return this.read()
      .farms.filter((f) => f.ownerId === ownerId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  }

  createField(ownerId, input) {
    const state = this.read();
    const farm = state.farms.find((f) => f.id === input.farmId && f.ownerId === ownerId);
    if (!farm) return null;
    const now = nowIso();
    const field = {
      id: crypto.randomUUID(),
      ownerId,
      farmId: input.farmId,
      name: input.name,
      crop: input.crop || 'Maize',
      season: input.season || 'Kharif',
      areaHectares: input.areaHectares ?? 0,
      areaValue: input.areaValue ?? input.areaHectares ?? 0,
      areaUnit: input.areaUnit || 'hectare',
      sowingDate: input.sowingDate || null,
      soilDescription: input.soilDescription || '',
      soilDescriptionSource: input.soilDescriptionSource || 'Farmer-reported',
      soilLabAvailable: Boolean(input.soilLabAvailable),
      soilLabSummary: input.soilLabSummary || '',
      createdAt: now
    };
    const cycle = {
      id: crypto.randomUUID(),
      ownerId,
      fieldId: field.id,
      crop: field.crop,
      season: field.season,
      stage: input.stage || 'V6',
      sowingDate: input.sowingDate || null,
      harvestDate: null,
      harvestQuantity: null,
      harvestUnit: null,
      notes: '',
      createdAt: now,
      updatedAt: now
    };
    state.fields.push(field);
    state.cropCycles.push(cycle);
    this.pushEvent(state, {
      ownerId,
      fieldId: field.id,
      recordedAt: now,
      createdAt: now,
      kind: 'field_created',
      eventType: 'field_created',
      sourceRecordId: field.id,
      provenance: 'farmer_reported',
      payload: { name: field.name, farmId: field.farmId }
    });
    this.pushEvent(state, {
      ownerId,
      fieldId: field.id,
      recordedAt: now,
      createdAt: now,
      kind: 'crop_planted',
      eventType: 'crop_planted',
      sourceRecordId: cycle.id,
      provenance: 'farmer_reported',
      payload: { crop: cycle.crop, season: cycle.season, sowingDate: cycle.sowingDate }
    });
    this.write(state);
    return field;
  }

  updateField(ownerId, fieldId, input) {
    const state = this.read();
    const field = state.fields.find((f) => f.id === fieldId && f.ownerId === ownerId);
    if (!field) return null;
    const changed = [];
    for (const key of [
      'name', 'crop', 'season', 'areaHectares', 'areaValue', 'areaUnit', 'sowingDate',
      'soilDescription', 'soilDescriptionSource', 'soilLabAvailable', 'soilLabSummary'
    ]) {
      if (input[key] !== undefined) {
        field[key] = input[key];
        changed.push(key);
      }
    }
    for (const key of ['sowingDate', 'soilLabSummary']) {
      if (Object.prototype.hasOwnProperty.call(input, key) && input[key] === null) {
        field[key] = null;
        if (!changed.includes(key)) changed.push(key);
      }
    }
    const now = nowIso();
    for (const cycle of state.cropCycles) {
      if (cycle.fieldId === field.id && cycle.ownerId === ownerId) {
        cycle.crop = field.crop;
        cycle.season = field.season;
        cycle.sowingDate = field.sowingDate;
        cycle.updatedAt = now;
      }
    }
    if (changed.length > 0) {
      this.pushEvent(state, {
        ownerId,
        fieldId: field.id,
        recordedAt: now,
        createdAt: now,
        kind: 'field_updated',
        eventType: 'field_info_updated',
        sourceRecordId: field.id,
        provenance: 'farmer_reported',
        payload: { changedFields: changed }
      });
    }
    this.write(state);
    return field;
  }

  getField(ownerId, fieldId) {
    return this.read().fields.find((f) => f.id === fieldId && f.ownerId === ownerId) || null;
  }

  listFields(ownerId, farmId) {
    return this.read()
      .fields.filter((f) => f.ownerId === ownerId && (!farmId || f.farmId === farmId))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  }

  mapIntervention(row) {
    const description = row.description ?? row.title ?? '';
    const notes = row.notes ?? row.details ?? '';
    return {
      id: row.id,
      ownerId: row.ownerId,
      fieldId: row.fieldId,
      cropCycleId: row.cropCycleId || null,
      type: INTERVENTION_TYPES.has(row.interventionType || row.type) ? (row.interventionType || row.type) : 'other',
      date: row.date || String(row.recordedAt || '').slice(0, 10),
      recordedAt: row.recordedAt,
      createdAt: row.createdAt || row.recordedAt,
      description,
      title: description,
      details: notes,
      notes,
      product: row.product || null,
      quantity: row.quantity === null || row.quantity === undefined ? null : Number(row.quantity),
      unit: row.unit || null,
      actionTaken: row.actionTaken || '',
      provenance: 'farmer_reported'
    };
  }

  mapFollowUp(row) {
    const reason = row.reason || row.title || '';
    const details = row.notes || row.details || '';
    return {
      id: row.id,
      ownerId: row.ownerId,
      fieldId: row.fieldId,
      observationId: row.observationId || null,
      assessmentId: row.assessmentId || null,
      cropCycleId: row.cropCycleId || null,
      recordedAt: row.recordedAt,
      createdAt: row.createdAt || row.recordedAt,
      dueDate: row.dueDate || null,
      reason,
      title: reason,
      details,
      notes: details,
      status: ['pending', 'completed', 'cancelled'].includes(row.status) ? row.status : 'pending',
      completedAt: row.completedAt || null,
      outcomeNotes: row.outcomeNotes || '',
      symptomsObserved: row.symptomsObserved || [],
      standingWaterObserved: row.standingWaterObserved ?? null,
      measuredFollowUp: row.measuredFollowUp || '',
      provenance: 'farmer_reported',
      isOverdue: isOverdue(row)
    };
  }

  buildIntervention(state, ownerId, fieldId, cycleId, input, now) {
    const description = input.description || input.title || '';
    const notes = input.notes ?? input.details ?? '';
    const type = INTERVENTION_TYPES.has(input.type || input.interventionType) ? (input.type || input.interventionType) : 'other';
    const recordedAt = input.recordedAt || (input.date ? `${input.date}T00:00:00.000Z` : now);
    return {
      id: crypto.randomUUID(),
      ownerId,
      fieldId,
      cropCycleId: cycleId,
      interventionType: type,
      type,
      date: input.date || recordedAt.slice(0, 10),
      recordedAt,
      createdAt: now,
      title: description,
      description,
      details: notes,
      notes,
      product: input.product || null,
      quantity: input.quantity ?? null,
      unit: input.unit || null,
      actionTaken: input.actionTaken || '',
      provenance: 'farmer_reported'
    };
  }

  pushIntervention(state, intervention) {
    state.interventions.push(intervention);
    this.pushEvent(state, {
      ownerId: intervention.ownerId,
      fieldId: intervention.fieldId,
      recordedAt: intervention.recordedAt,
      createdAt: intervention.createdAt,
      kind: 'intervention',
      eventType: 'intervention_recorded',
      sourceRecordId: intervention.id,
      provenance: 'farmer_reported',
      payload: {
        interventionId: intervention.id,
        interventionType: intervention.interventionType,
        date: intervention.date,
        description: intervention.description
      }
    });
  }

  createIntervention(ownerId, fieldId, input) {
    const state = this.read();
    const field = state.fields.find((f) => f.id === fieldId && f.ownerId === ownerId);
    if (!field) return null;
    const cycle = state.cropCycles.find((c) => c.fieldId === fieldId && c.ownerId === ownerId);
    let cropCycleId = input.cropCycleId || cycle?.id || null;
    if (input.cropCycleId) {
      const owned = state.cropCycles.find((c) => c.id === input.cropCycleId && c.ownerId === ownerId && c.fieldId === fieldId);
      if (!owned) return null;
      cropCycleId = owned.id;
    }
    const now = nowIso();
    const intervention = this.buildIntervention(state, ownerId, fieldId, cropCycleId, input, now);
    this.pushIntervention(state, intervention);
    this.write(state);
    return this.mapIntervention(intervention);
  }

  createFollowUp(ownerId, fieldId, input) {
    const state = this.read();
    const field = state.fields.find((f) => f.id === fieldId && f.ownerId === ownerId);
    if (!field) return null;
    if (input.kind === 'intervention') {
      const now = nowIso();
      const cycle = state.cropCycles.find((c) => c.fieldId === fieldId && c.ownerId === ownerId);
      const intervention = this.buildIntervention(state, ownerId, fieldId, cycle?.id || null, {
        type: input.interventionType,
        date: input.date,
        recordedAt: input.recordedAt,
        description: input.title,
        details: input.details,
        notes: input.notes,
        product: input.product,
        quantity: input.quantity,
        unit: input.unit,
        actionTaken: input.actionTaken
      }, now);
      this.pushIntervention(state, intervention);
      this.write(state);
      return this.mapIntervention(intervention);
    }

    const now = nowIso();
    const recordedAt = input.recordedAt || now;
    const reason = input.reason || input.title || '';
    const notes = input.notes ?? input.details ?? '';
    const status = input.status || (input.dueDate ? 'pending' : 'completed');
    const dueDate = input.dueDate || (status === 'completed' ? recordedAt.slice(0, 10) : null);
    const completionTime = status === 'completed' ? (input.completedAt || recordedAt) : null;
    const followUp = {
      id: crypto.randomUUID(),
      ownerId,
      fieldId,
      observationId: input.observationId || null,
      assessmentId: input.assessmentId || null,
      cropCycleId: state.cropCycles.find((c) => c.fieldId === fieldId && c.ownerId === ownerId)?.id || null,
      recordedAt,
      createdAt: now,
      dueDate,
      reason,
      title: reason,
      details: notes,
      notes,
      status,
      completedAt: completionTime,
      outcomeNotes: input.outcomeNotes || (status === 'completed' ? (input.measuredFollowUp || '') : ''),
      symptomsObserved: input.symptomsObserved || [],
      standingWaterObserved: input.standingWaterObserved ?? null,
      measuredFollowUp: input.measuredFollowUp || '',
      provenance: 'farmer_reported'
    };
    state.followUps.push(followUp);
    this.pushEvent(state, {
      ownerId,
      fieldId,
      recordedAt,
      createdAt: now,
      kind: 'follow_up',
      eventType: status === 'pending' ? 'follow_up_scheduled' : 'follow_up_completed',
      sourceRecordId: followUp.id,
      provenance: 'farmer_reported',
      payload: {
        followUpId: followUp.id,
        dueDate: followUp.dueDate,
        reason: followUp.reason,
        status: followUp.status,
        observationId: followUp.observationId,
        assessmentId: followUp.assessmentId
      }
    });
    this.write(state);
    return this.mapFollowUp(followUp);
  }

  listInterventions(ownerId, fieldId) {
    const state = this.read();
    if (!state.fields.some((f) => f.id === fieldId && f.ownerId === ownerId)) return null;
    return state.interventions
      .filter((i) => i.fieldId === fieldId && i.ownerId === ownerId)
      .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt) || (b.createdAt || '').localeCompare(a.createdAt || '') || b.id.localeCompare(a.id))
      .map((i) => this.mapIntervention(i));
  }

  listFollowUps(ownerId, fieldId) {
    const state = this.read();
    if (!state.fields.some((f) => f.id === fieldId && f.ownerId === ownerId)) return null;
    return state.followUps
      .filter((f) => f.fieldId === fieldId && f.ownerId === ownerId)
      .sort((a, b) => (b.createdAt || b.recordedAt || '').localeCompare(a.createdAt || a.recordedAt || '') || b.id.localeCompare(a.id))
      .map((f) => this.mapFollowUp(f));
  }

  updateFollowUp(ownerId, followUpId, input) {
    const state = this.read();
    const row = state.followUps.find((f) => f.id === followUpId && f.ownerId === ownerId);
    if (!row) return null;
    const previousStatus = row.status || 'pending';
    if (input.status !== undefined && previousStatus !== 'pending' && input.status !== previousStatus) {
      throw Object.assign(new Error('Follow-up is already closed'), { status: 409, code: 'FOLLOW_UP_CLOSED' });
    }
    if (Object.prototype.hasOwnProperty.call(input, 'dueDate')) row.dueDate = input.dueDate ?? row.dueDate;
    if (Object.prototype.hasOwnProperty.call(input, 'outcomeNotes')) row.outcomeNotes = input.outcomeNotes ?? '';
    const now = nowIso();
    if (input.status !== undefined) {
      row.status = input.status;
      if (input.status === 'completed') {
        row.completedAt = row.completedAt || now;
      } else if (input.status === 'cancelled') {
        row.completedAt = null;
      }
    }
    const mapped = this.mapFollowUp(row);
    if (input.status !== undefined && input.status !== previousStatus) {
      const eventType = input.status === 'completed' ? 'follow_up_completed' : 'follow_up_cancelled';
      this.pushEvent(state, {
        ownerId,
        fieldId: row.fieldId,
        recordedAt: now,
        createdAt: now,
        kind: 'follow_up',
        eventType,
        sourceRecordId: row.id,
        provenance: 'farmer_reported',
        payload: {
          followUpId: row.id,
          dueDate: row.dueDate || null,
          status: row.status,
          outcomeNotes: row.outcomeNotes || ''
        }
      });
    }
    this.write(state);
    return mapped;
  }

  createObservation(ownerId, input) {
    const state = this.read();
    const field = state.fields.find((f) => f.id === input.fieldId && f.ownerId === ownerId);
    if (!field) return null;
    const now = nowIso();
    const observation = {
      id: crypto.randomUUID(),
      ownerId,
      fieldId: input.fieldId,
      recordedAt: input.recordedAt || now,
      cropStage: input.cropStage,
      symptoms: input.symptoms || [],
      standingWater: Boolean(input.standingWater),
      standingWaterHours: input.standingWaterHours ?? null,
      waterContext: input.waterContext || 'normal_moisture',
      soilTestAvailable: Boolean(input.soilTestAvailable),
      soilTestNotes: input.soilTestNotes || '',
      notes: input.notes || '',
      photos: [],
      createdAt: now
    };
    state.observations.push(observation);
    this.pushEvent(state, {
      ownerId,
      fieldId: observation.fieldId,
      recordedAt: observation.recordedAt,
      createdAt: now,
      kind: 'observation',
      eventType: 'observation_submitted',
      sourceRecordId: observation.id,
      provenance: 'observed',
      payload: {
        observationId: observation.id,
        cropStage: observation.cropStage,
        symptoms: observation.symptoms,
        standingWater: observation.standingWater
      }
    });
    this.write(state);
    return observation;
  }

  getObservation(ownerId, observationId) {
    const state = this.read();
    const obs = state.observations.find((o) => o.id === observationId && o.ownerId === ownerId);
    if (!obs) return null;
    return {
      ...obs,
      photos: state.photographs.filter((p) => p.ownerId === ownerId && p.observationId === observationId)
    };
  }

  listObservations(ownerId, fieldId) {
    const state = this.read();
    if (!state.fields.some((f) => f.id === fieldId && f.ownerId === ownerId)) return null;
    const photographs = state.photographs.filter((p) => p.ownerId === ownerId && p.fieldId === fieldId);
    return state.observations
      .filter((o) => o.fieldId === fieldId && o.ownerId === ownerId)
      .sort((a, b) => a.recordedAt.localeCompare(b.recordedAt) || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
      .map((o) => ({ ...o, photos: photographs.filter((p) => p.observationId === o.id) }));
  }

  addPhotograph(ownerId, observationId, input) {
    const state = this.read();
    const obs = state.observations.find((o) => o.id === observationId && o.ownerId === ownerId);
    const field = obs && state.fields.find((f) => f.id === obs.fieldId && f.ownerId === ownerId);
    if (!obs || !field) return null;
    const now = nowIso();
    const photo = {
      id: crypto.randomUUID(),
      ownerId,
      observationId,
      fieldId: obs.fieldId,
      fileName: input.fileName,
      mimeType: input.mimeType,
      storagePath: input.storagePath,
      storageBucket: input.storageBucket,
      sizeBytes: input.sizeBytes,
      note: input.note || '',
      capturedAt: input.capturedAt || now,
      createdAt: now
    };
    state.photographs.push(photo);
    this.pushEvent(state, {
      ownerId,
      fieldId: photo.fieldId,
      recordedAt: photo.capturedAt,
      createdAt: now,
      kind: 'photograph',
      eventType: 'photograph_uploaded',
      sourceRecordId: photo.id,
      provenance: 'observed',
      payload: {
        photographId: photo.id,
        observationId: photo.observationId,
        fileName: photo.fileName,
        mimeType: photo.mimeType,
        sizeBytes: photo.sizeBytes
      }
    });
    this.write(state);
    return photo;
  }

  getPhotograph(ownerId, photographId) {
    return this.read().photographs.find((p) => p.id === photographId && p.ownerId === ownerId) || null;
  }

  saveAssessment(ownerId, observation, result) {
    const state = this.read();
    const obs = state.observations.find((o) => o.id === observation.id && o.ownerId === ownerId);
    if (!obs) return null;
    const engineVersion = result.engine_version || 'unknown';
    const priorVersions = state.assessments.filter(
      (a) => a.observationId === obs.id && a.engineVersion === engineVersion && a.ownerId === ownerId
    );
    const version = priorVersions.length + 1;
    const previous = priorVersions.sort((a, b) => b.version - a.version)[0] || null;
    const now = nowIso();
    const assessment = {
      id: crypto.randomUUID(),
      ownerId,
      observationId: obs.id,
      fieldId: obs.fieldId,
      engineVersion,
      version,
      valid: Boolean(result.valid),
      epistemicClass: result.epistemic_class || '',
      primaryHypothesis: result.primary_hypothesis || '',
      supportingEvidence: result.supporting_evidence || '',
      contradictingEvidence: result.contradicting_evidence || '',
      missingEvidence: result.missing_evidence || '',
      recommendation: result.recommendation || '',
      rawResult: result,
      createdAt: now
    };
    state.assessments.push(assessment);
    for (const h of result.hypotheses || []) {
      state.hypotheses.push({
        id: crypto.randomUUID(),
        ownerId,
        assessmentId: assessment.id,
        rank: h.rank,
        title: h.title,
        rationale: h.rationale || '',
        supportingEvidence: h.supporting_evidence || '',
        contradictingEvidence: h.contradicting_evidence || '',
        missingEvidence: h.missing_evidence || ''
      });
    }
    for (const e of result.evidence || []) {
      state.evidence.push({
        id: crypto.randomUUID(),
        ownerId,
        assessmentId: assessment.id,
        kind: e.kind,
        text: e.text,
        epistemicClass: e.epistemic_class
      });
    }
    this.pushEvent(state, {
      ownerId,
      fieldId: obs.fieldId,
      recordedAt: now,
      createdAt: now,
      kind: 'assessment',
      eventType: version === 1 ? 'assessment_generated' : 'assessment_updated',
      sourceRecordId: assessment.id,
      provenance: 'inferred',
      payload: {
        assessmentId: assessment.id,
        observationId: obs.id,
        engineVersion,
        version,
        primaryHypothesis: assessment.primaryHypothesis,
        supersedesAssessmentId: previous?.id || null
      }
    });
    if (previous) {
      this.pushEvent(state, {
        ownerId,
        fieldId: obs.fieldId,
        recordedAt: now,
        createdAt: now,
        kind: 'assessment',
        eventType: 'assessment_superseded',
        sourceRecordId: previous.id,
        provenance: 'inferred',
        payload: {
          assessmentId: assessment.id,
          supersededAssessmentId: previous.id,
          engineVersion,
          version
        }
      });
    }
    this.write(state);
    return this.hydrateAssessment(state, assessment);
  }

  hydrateAssessment(state, assessment) {
    return {
      ...assessment,
      hypotheses: state.hypotheses.filter((h) => h.assessmentId === assessment.id),
      evidence: state.evidence.filter((e) => e.assessmentId === assessment.id),
      missingInformation: assessment.rawResult?.missing_information || [],
      recommendations: assessment.rawResult?.recommendations || []
    };
  }

  getAssessment(ownerId, assessmentId) {
    const state = this.read();
    const assessment = state.assessments.find((a) => a.id === assessmentId && a.ownerId === ownerId);
    if (!assessment) return null;
    return this.hydrateAssessment(state, assessment);
  }

  listAssessments(ownerId, fieldId) {
    const state = this.read();
    if (!state.fields.some((f) => f.id === fieldId && f.ownerId === ownerId)) return null;
    return state.assessments
      .filter((a) => a.fieldId === fieldId && a.ownerId === ownerId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
      .map((a) => this.hydrateAssessment(state, a));
  }

  listObservationAssessments(ownerId, observationId) {
    const state = this.read();
    const obs = state.observations.find((o) => o.id === observationId && o.ownerId === ownerId);
    if (!obs) return null;
    return state.assessments
      .filter((a) => a.observationId === observationId && a.ownerId === ownerId)
      .sort((a, b) => a.version - b.version || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
      .map((a) => this.hydrateAssessment(state, a));
  }

  buildCropCycle(state, ownerId, field, cycle) {
    const history = state.cropStageHistory
      .filter((s) => s.fieldId === field.id && s.ownerId === ownerId)
      .sort((a, b) => a.observedOn.localeCompare(b.observedOn) || a.recordedAt.localeCompare(b.recordedAt) || a.id.localeCompare(b.id));
    const supersededIds = new Set(history.map((s) => s.supersedesStageId).filter(Boolean));
    const active = history.filter((s) => !supersededIds.has(s.id));
    const current = active.length > 0 ? active[active.length - 1] : null;
    return {
      id: cycle.id,
      ownerId: cycle.ownerId,
      fieldId: cycle.fieldId,
      crop: cycle.crop,
      season: cycle.season,
      stage: current ? current.stage : cycle.stage,
      sowingDate: cycle.sowingDate || null,
      harvestDate: cycle.harvestDate || null,
      harvestQuantity: cycle.harvestQuantity === null || cycle.harvestQuantity === undefined ? null : Number(cycle.harvestQuantity),
      harvestUnit: cycle.harvestUnit || null,
      notes: cycle.notes || '',
      createdAt: cycle.createdAt,
      updatedAt: cycle.updatedAt || cycle.createdAt,
      stageHistory: history.map((s) => ({
        id: s.id,
        ownerId: s.ownerId,
        fieldId: s.fieldId,
        cropCycleId: s.cropCycleId,
        stage: s.stage,
        observedOn: s.observedOn,
        recordedAt: s.recordedAt,
        provenance: s.provenance || 'farmer_reported',
        notes: s.notes || '',
        supersedesStageId: s.supersedesStageId || null,
        createdAt: s.createdAt || s.recordedAt,
        isCorrection: Boolean(s.supersedesStageId)
      })),
      currentStage: current ? {
        id: current.id,
        stage: current.stage,
        observedOn: current.observedOn,
        recordedAt: current.recordedAt,
        provenance: current.provenance || 'farmer_reported',
        notes: current.notes || ''
      } : null,
      missing: {
        sowingDate: !cycle.sowingDate,
        cropStage: !current,
        harvestDate: !cycle.harvestDate,
        harvestQuantity: cycle.harvestQuantity === null || cycle.harvestQuantity === undefined,
        cropCycleNotes: !(cycle.notes || '').trim()
      }
    };
  }

  getCropCycle(ownerId, fieldId) {
    const state = this.read();
    const field = state.fields.find((f) => f.id === fieldId && f.ownerId === ownerId);
    if (!field) return null;
    const cycle = state.cropCycles.find((c) => c.fieldId === fieldId && c.ownerId === ownerId);
    if (!cycle) return null;
    return this.buildCropCycle(state, ownerId, field, cycle);
  }

  updateCropCycle(ownerId, fieldId, input) {
    const state = this.read();
    const field = state.fields.find((f) => f.id === fieldId && f.ownerId === ownerId);
    if (!field) return null;
    const cycle = state.cropCycles.find((c) => c.fieldId === fieldId && c.ownerId === ownerId);
    if (!cycle) return null;
    const now = nowIso();
    const changed = [];
    for (const key of ['crop', 'season', 'sowingDate', 'harvestDate', 'harvestQuantity', 'harvestUnit', 'notes']) {
      if (Object.prototype.hasOwnProperty.call(input, key) && input[key] !== undefined) {
        cycle[key] = input[key];
        changed.push(key);
      }
    }
    if (input.crop !== undefined) field.crop = input.crop;
    if (input.season !== undefined) field.season = input.season;
    if (Object.prototype.hasOwnProperty.call(input, 'sowingDate')) field.sowingDate = input.sowingDate ?? null;
    cycle.updatedAt = now;

    const plantingChanged = changed.includes('crop') || changed.includes('sowingDate');
    const harvestChanged = changed.includes('harvestDate') || changed.includes('harvestQuantity') || changed.includes('harvestUnit');
    const metaChanged = changed.some((k) => !['crop', 'sowingDate', 'harvestDate', 'harvestQuantity', 'harvestUnit'].includes(k));
    if (plantingChanged) {
      this.pushEvent(state, {
        ownerId,
        fieldId,
        recordedAt: now,
        createdAt: now,
        kind: 'crop_planted',
        eventType: 'crop_planted',
        sourceRecordId: cycle.id,
        provenance: 'farmer_reported',
        payload: { crop: cycle.crop, season: cycle.season, sowingDate: cycle.sowingDate || null }
      });
    }
    if (harvestChanged) {
      this.pushEvent(state, {
        ownerId,
        fieldId,
        recordedAt: now,
        createdAt: now,
        kind: 'harvest',
        eventType: 'harvest_recorded',
        sourceRecordId: cycle.id,
        provenance: 'farmer_reported',
        payload: {
          harvestDate: cycle.harvestDate || null,
          harvestQuantity: cycle.harvestQuantity ?? null,
          harvestUnit: cycle.harvestUnit || null
        }
      });
    }
    if (metaChanged) {
      this.pushEvent(state, {
        ownerId,
        fieldId,
        recordedAt: now,
        createdAt: now,
        kind: 'field_updated',
        eventType: 'field_info_updated',
        sourceRecordId: cycle.id,
        provenance: 'farmer_reported',
        payload: { changedFields: changed.filter((k) => k !== 'crop' && k !== 'sowingDate' && !['harvestDate', 'harvestQuantity', 'harvestUnit'].includes(k)) }
      });
    }
    if (changed.length === 0) {
      // no-op update still bumps no history
      delete cycle.updatedAt;
    }
    this.write(state);
    return this.getCropCycle(ownerId, fieldId);
  }

  recordCropStage(ownerId, fieldId, input) {
    const state = this.read();
    const field = state.fields.find((f) => f.id === fieldId && f.ownerId === ownerId);
    if (!field) return null;
    const cycle = state.cropCycles.find((c) => c.fieldId === fieldId && c.ownerId === ownerId);
    if (!cycle) return null;
    if (input.correctsStageId) {
      const target = state.cropStageHistory.find(
        (s) => s.id === input.correctsStageId && s.ownerId === ownerId && s.fieldId === fieldId
      );
      if (!target) return null;
    }
    const now = nowIso();
    const observedOn = input.observedOn || todayUtcDate();
    const record = {
      id: crypto.randomUUID(),
      ownerId,
      fieldId,
      cropCycleId: cycle.id,
      stage: input.stage,
      observedOn,
      recordedAt: input.observedOn ? `${input.observedOn}T12:00:00.000Z` : now,
      provenance: input.provenance || 'farmer_reported',
      notes: input.notes || '',
      supersedesStageId: input.correctsStageId || null,
      createdAt: now
    };
    state.cropStageHistory.push(record);
    cycle.stage = record.stage;
    cycle.updatedAt = now;
    this.pushEvent(state, {
      ownerId,
      fieldId,
      recordedAt: record.recordedAt,
      createdAt: now,
      kind: 'crop_stage',
      eventType: 'crop_stage_recorded',
      sourceRecordId: record.id,
      provenance: record.provenance,
      payload: {
        stageRecordId: record.id,
        stage: record.stage,
        observedOn: record.observedOn,
        notes: record.notes,
        supersedesStageId: record.supersedesStageId,
        isCorrection: Boolean(record.supersedesStageId)
      }
    });
    this.write(state);
    return {
      ...record,
      isCorrection: Boolean(record.supersedesStageId)
    };
  }

  getTimeline(ownerId, fieldId, { filter = 'all', limit = 20, offset = 0 } = {}) {
    const state = this.read();
    if (!state.fields.some((f) => f.id === fieldId && f.ownerId === ownerId)) return null;
    const matchesFilter = (event) => {
      if (filter === 'all') return true;
      if (filter === 'observations') return event.eventType === 'observation_submitted';
      if (filter === 'assessments') return ['assessment_generated', 'assessment_updated', 'assessment_superseded'].includes(event.eventType);
      if (filter === 'photographs') return event.eventType === 'photograph_uploaded';
      if (filter === 'interventions') return event.eventType === 'intervention_recorded';
      if (filter === 'crop_stages') return event.eventType === 'crop_stage_recorded';
      if (filter === 'follow_ups') return ['follow_up_scheduled', 'follow_up_completed', 'follow_up_cancelled'].includes(event.eventType);
      return true;
    };
    const events = state.historicalEvents
      .filter((e) => e.fieldId === fieldId && e.ownerId === ownerId && matchesFilter(e))
      .sort((a, b) =>
        b.recordedAt.localeCompare(a.recordedAt)
        || (b.createdAt || '').localeCompare(a.createdAt || '')
        || b.id.localeCompare(a.id)
      );
    const items = events.slice(offset, offset + limit).map((e) => ({
      id: e.id,
      ownerId: e.ownerId,
      fieldId: e.fieldId,
      eventType: e.eventType,
      eventAt: e.recordedAt,
      createdAt: e.createdAt || e.recordedAt,
      sourceRecordId: e.sourceRecordId || e.entityId || null,
      provenance: e.provenance || 'farmer_reported',
      data: e.payload || {}
    }));
    return {
      items,
      total: events.length,
      limit,
      offset,
      hasMore: offset + items.length < events.length
    };
  }

  getFieldHistory(ownerId, fieldId) {
    const state = this.read();
    const field = state.fields.find((f) => f.id === fieldId && f.ownerId === ownerId);
    if (!field) return null;
    const photographs = state.photographs
      .filter((p) => p.fieldId === fieldId && p.ownerId === ownerId)
      .sort((a, b) => a.capturedAt.localeCompare(b.capturedAt) || a.id.localeCompare(b.id));
    const observations = state.observations
      .filter((o) => o.fieldId === fieldId && o.ownerId === ownerId)
      .sort((a, b) => a.recordedAt.localeCompare(b.recordedAt) || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
      .map((o) => ({ ...o, photos: photographs.filter((p) => p.observationId === o.id) }));
    const events = state.historicalEvents
      .filter((e) => e.fieldId === fieldId && e.ownerId === ownerId)
      .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt) || b.id.localeCompare(a.id));
    const assessments = state.assessments
      .filter((a) => a.fieldId === fieldId && a.ownerId === ownerId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
      .map((a) => this.hydrateAssessment(state, a));
    const interventions = state.interventions
      .filter((i) => i.fieldId === fieldId && i.ownerId === ownerId)
      .sort((a, b) => a.recordedAt.localeCompare(b.recordedAt) || a.id.localeCompare(b.id))
      .map((i) => this.mapIntervention(i));
    const followUps = state.followUps
      .filter((f) => f.fieldId === fieldId && f.ownerId === ownerId)
      .sort((a, b) => a.recordedAt.localeCompare(b.recordedAt) || a.id.localeCompare(b.id))
      .map((f) => this.mapFollowUp(f));
    const comparisons = observations.slice(1).map((curr, idx) => {
      const prev = observations[idx];
      return {
        fromObservationId: prev.id,
        toObservationId: curr.id,
        fromRecordedAt: prev.recordedAt,
        toRecordedAt: curr.recordedAt,
        symptomChange: {
          added: curr.symptoms.filter((s) => !prev.symptoms.includes(s)),
          removed: prev.symptoms.filter((s) => !curr.symptoms.includes(s))
        },
        standingWaterChanged: prev.standingWater !== curr.standingWater,
        cropStageChanged: prev.cropStage !== curr.cropStage
      };
    });
    return {
      field,
      observations,
      assessments,
      events,
      interventions,
      followUps,
      photographs,
      comparisons
    };
  }
}
