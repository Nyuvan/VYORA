import { z } from 'zod';

/**
 * Zod schemas for the localStorage boundary.
 *
 * The default store parser validates anything read from browser storage before
 * it reaches the UI; callers may inject a parser for focused tests.
 */

const isoDateString = z.string().min(1).refine((v) => !Number.isNaN(Date.parse(v)), {
  message: 'Expected an ISO date string',
});

export const cropStageIdSchema = z.enum(['VE_V2', 'V4_V6', 'V8_V12', 'VT_R1', 'R2_R5']);

export const symptomIdSchema = z.enum([
  'lower_leaf_yellowing',
  'upper_leaf_banding',
  'leaf_spots_lesions',
  'whorl_feeding_frass',
  'wilting_wet_soil',
  'patchy_stunting',
]);

export const waterContextIdSchema = z.enum([
  'heavy_rain_poor_drainage',
  'furrow_flood_irrigation',
  'rainfed_dry_spell',
  'normal_moisture',
]);

/** Only inline image data URLs or blob URLs are accepted for local photo previews. */
const photoPreviewSchema = z
  .string()
  .max(2_000_000)
  .refine((v) => v.startsWith('data:image/') || v.startsWith('blob:'), {
    message: 'Photo preview must be a local data/blob image URL',
  });

export const photoReferenceSchema = z.object({
  id: z.string().min(1).max(120),
  fileName: z.string().max(240),
  mimeType: z.string().max(80),
  previewDataUrl: photoPreviewSchema.optional(),
  capturedAt: isoDateString,
  note: z.string().max(500),
});

export const farmRecordSchema = z.object({
  id: z.string().min(1).max(120),
  name: z.string().min(1).max(160),
  district: z.string().min(1).max(120),
  state: z.literal('Bihar'),
  isSample: z.boolean(),
  createdAt: isoDateString,
});

export const fieldRecordSchema = z.object({
  id: z.string().min(1).max(120),
  farmId: z.string().min(1).max(120),
  name: z.string().min(1).max(160),
  crop: z.literal('Maize'),
  season: z.enum(['Kharif', 'Rabi', 'Spring']),
  areaHectares: z.number().finite().positive().max(10_000),
  soilDescription: z.string().max(400),
  soilDescriptionSource: z.enum(['Farmer-reported', 'Measured']),
  soilLabAvailable: z.boolean(),
  soilLabSummary: z.string().max(600).optional(),
  isSample: z.boolean(),
  createdAt: isoDateString,
});

export const fieldObservationSchema = z.object({
  id: z.string().min(1).max(120),
  fieldId: z.string().min(1).max(120),
  recordedAt: isoDateString,
  cropStage: cropStageIdSchema,
  symptoms: z.array(symptomIdSchema).max(12),
  standingWater: z.boolean(),
  standingWaterHours: z.number().finite().min(0).max(2000).optional(),
  waterContext: waterContextIdSchema,
  soilTestAvailable: z.boolean(),
  soilTestNotes: z.string().max(600).optional(),
  notes: z.string().max(4000),
  photos: z.array(photoReferenceSchema).max(6),
  isSample: z.boolean(),
});

export const fieldHistoryEntrySchema = z.object({
  id: z.string().min(1).max(120),
  fieldId: z.string().min(1).max(120),
  recordedAt: isoDateString,
  kind: z.enum(['observation', 'intervention', 'follow_up']),
  title: z.string().min(1).max(200),
  details: z.string().max(2000),
  observationId: z.string().min(1).max(120).optional(),
  standingWaterObserved: z.boolean().optional(),
  symptomsObserved: z.array(symptomIdSchema).max(12).optional(),
  actionTaken: z.string().max(600).optional(),
  measuredFollowUp: z.string().max(600).optional(),
  isSample: z.boolean(),
});

export const vyoraLocalStoreStateSchema = z
  .object({
    schemaVersion: z.literal(1),
    farms: z.array(farmRecordSchema).max(500),
    fields: z.array(fieldRecordSchema).max(2000),
    observations: z.array(fieldObservationSchema).max(10_000),
    history: z.array(fieldHistoryEntrySchema).max(20_000),
  })
  .superRefine((state, ctx) => {
    const checkUniqueIds = (records: Array<{ id: string }>, collection: string) => {
      const seen = new Set<string>();
      records.forEach((record, index) => {
        if (seen.has(record.id)) {
          ctx.addIssue({
            code: 'custom',
            path: [collection, index, 'id'],
            message: `Duplicate ${collection} id`,
          });
        }
        seen.add(record.id);
      });
    };

    checkUniqueIds(state.farms, 'farms');
    checkUniqueIds(state.fields, 'fields');
    checkUniqueIds(state.observations, 'observations');
    checkUniqueIds(state.history, 'history');

    const farmIds = new Set(state.farms.map((farm) => farm.id));
    const fieldById = new Map(state.fields.map((field) => [field.id, field]));
    const observationById = new Map(
      state.observations.map((observation) => [observation.id, observation]),
    );

    state.fields.forEach((field, index) => {
      if (!farmIds.has(field.farmId)) {
        ctx.addIssue({
          code: 'custom',
          path: ['fields', index, 'farmId'],
          message: 'Field references a farm that does not exist',
        });
      }
    });

    state.observations.forEach((observation, index) => {
      if (!fieldById.has(observation.fieldId)) {
        ctx.addIssue({
          code: 'custom',
          path: ['observations', index, 'fieldId'],
          message: 'Observation references a field that does not exist',
        });
      }
    });

    state.history.forEach((entry, index) => {
      const field = fieldById.get(entry.fieldId);
      if (!field) {
        ctx.addIssue({
          code: 'custom',
          path: ['history', index, 'fieldId'],
          message: 'History entry references a field that does not exist',
        });
      }
      if (entry.observationId) {
        const observation = observationById.get(entry.observationId);
        if (!observation || (field && observation.fieldId !== field.id)) {
          ctx.addIssue({
            code: 'custom',
            path: ['history', index, 'observationId'],
            message: 'History entry references a missing observation or a different field',
          });
        }
      }
    });
  });

export type ValidatedVyoraStore = z.infer<typeof vyoraLocalStoreStateSchema>;

/**
 * Boundary parser signature compatible with `BoundaryParser<VyoraLocalStoreState>`.
 * Returns null (rather than throwing) so the store can fall back to the clean sample.
 */
export function parseVyoraStore(raw: unknown): ValidatedVyoraStore | null {
  const result = vyoraLocalStoreStateSchema.safeParse(raw);
  return result.success ? result.data : null;
}
