import type { VyoraLocalStoreState } from '../domain/models';

export function createSeededBiharMaizeState(): VyoraLocalStoreState {
  return {
    schemaVersion: 1,
    farms: [
      {
        id: 'farm-sample-samastipur',
        name: 'Sample Demo Farm — Kalyanpur Cluster',
        district: 'Samastipur',
        state: 'Bihar',
        isSample: true,
        createdAt: '2026-07-18T06:30:00.000Z',
      },
    ],
    fields: [
      {
        id: 'field-sample-maize-plot-a',
        farmId: 'farm-sample-samastipur',
        name: 'Plot A — Kharif Maize (Sample Field)',
        crop: 'Maize',
        season: 'Kharif',
        areaHectares: 0.8,
        soilDescription: 'Alluvial Gangetic loam, low-lying eastern bund (farmer-reported)',
        soilDescriptionSource: 'Farmer-reported',
        soilLabAvailable: false,
        isSample: true,
        createdAt: '2026-07-18T06:35:00.000Z',
      },
    ],
    observations: [
      {
        id: 'obs-sample-1',
        fieldId: 'field-sample-maize-plot-a',
        recordedAt: '2026-07-20T07:15:00.000Z',
        cropStage: 'V4_V6',
        symptoms: ['lower_leaf_yellowing', 'patchy_stunting'],
        standingWater: true,
        standingWaterHours: 36,
        waterContext: 'heavy_rain_poor_drainage',
        soilTestAvailable: false,
        notes:
          'Sample record: Lower leaves turning pale yellow along low-lying eastern edge after 2 days of monsoon rain; water still standing in furrows (~36 hours). Soil lab report not available.',
        photos: [],
        isSample: true,
      },
    ],
    history: [
      {
        id: 'hist-sample-1',
        fieldId: 'field-sample-maize-plot-a',
        recordedAt: '2026-07-20T07:15:00.000Z',
        kind: 'observation',
        title: 'Baseline V4–V6 scout (Sample Demo)',
        details:
          'Farmer-reported standing water (~36h) and lower-leaf yellowing along eastern edge. Soil lab test unavailable.',
        observationId: 'obs-sample-1',
        standingWaterObserved: true,
        symptomsObserved: ['lower_leaf_yellowing', 'patchy_stunting'],
        isSample: true,
      },
      {
        id: 'hist-sample-2',
        fieldId: 'field-sample-maize-plot-a',
        recordedAt: '2026-07-21T11:00:00.000Z',
        kind: 'intervention',
        title: 'Cleared eastern furrow outlet (Sample Demo)',
        details:
          'Opened shallow surface drain at eastern bund to release ponded rainwater. No fertilizer applied while water remained in soil.',
        actionTaken: 'Opened surface drainage channel along eastern bund',
        standingWaterObserved: false,
        symptomsObserved: ['lower_leaf_yellowing', 'patchy_stunting'],
        isSample: true,
      },
    ],
  };
}
