import assert from 'node:assert/strict';
import test from 'node:test';
import { parseVyoraStore } from '../src/types/storeSchema.ts';

const validStore = {
  schemaVersion: 1,
  farms: [{
    id: 'farm-1', name: 'Demo farm', district: 'Nalanda', state: 'Bihar',
    isSample: true, createdAt: '2026-12-28T00:00:00.000Z',
  }],
  fields: [{
    id: 'field-1', farmId: 'farm-1', name: 'Sample plot', crop: 'Maize', season: 'Kharif',
    areaHectares: 1, soilDescription: 'Unknown', soilDescriptionSource: 'Farmer-reported',
    soilLabAvailable: false, isSample: true, createdAt: '2026-12-28T00:00:00.000Z',
  }],
  observations: [{
    id: 'obs-1', fieldId: 'field-1', recordedAt: '2026-12-28T00:00:00.000Z',
    cropStage: 'V4_V6', symptoms: ['lower_leaf_yellowing'], standingWater: true,
    waterContext: 'heavy_rain_poor_drainage', soilTestAvailable: false,
    notes: '', photos: [], isSample: true,
  }],
  history: [],
};

test('accepts valid structured demo state', () => {
  assert.deepEqual(parseVyoraStore(validStore), validStore);
});

test('rejects malformed records and unsupported enum values', () => {
  const malformed = structuredClone(validStore);
  malformed.observations[0].symptoms = ['invented-diagnosis'];
  assert.equal(parseVyoraStore(malformed), null);
});

test('rejects oversized collections before returning state', () => {
  const oversized = { ...validStore, farms: Array(501).fill(validStore.farms[0]) };
  assert.equal(parseVyoraStore(oversized), null);
});

test('rejects references to missing records and duplicate identifiers', () => {
  const orphanedField = structuredClone(validStore);
  orphanedField.fields[0].farmId = 'missing-farm';
  assert.equal(parseVyoraStore(orphanedField), null);

  const orphanedObservation = structuredClone(validStore);
  orphanedObservation.observations[0].fieldId = 'missing-field';
  assert.equal(parseVyoraStore(orphanedObservation), null);

  const orphanedHistory = structuredClone(validStore);
  orphanedHistory.history.push({
    id: 'history-1', fieldId: 'field-1', recordedAt: '2026-12-28T00:00:00.000Z',
    kind: 'observation', title: 'Detached reference', details: '', observationId: 'missing-observation',
    isSample: true,
  });
  assert.equal(parseVyoraStore(orphanedHistory), null);

  const duplicateField = structuredClone(validStore);
  duplicateField.fields.push({ ...duplicateField.fields[0], name: 'Duplicate id' });
  assert.equal(parseVyoraStore(duplicateField), null);
});

test('rejects non-local photo references', () => {
  const externalPhoto = structuredClone(validStore);
  externalPhoto.observations[0].photos = [{
    id: 'photo-1', fileName: 'leaf.png', mimeType: 'image/png',
    previewDataUrl: 'https://example.invalid/leaf.png',
    capturedAt: '2026-12-28T00:00:00.000Z', note: 'sample',
  }];
  assert.equal(parseVyoraStore(externalPhoto), null);
});
