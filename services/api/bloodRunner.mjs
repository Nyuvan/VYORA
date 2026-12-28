import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const bloodPocDir = path.resolve(__dirname, '../../services/blood-poc');

function resolveBloodBin() {
  if (process.env.BLOOD_BIN) return process.env.BLOOD_BIN;
  const homeBin = path.join(process.env.HOME || '', '.local/blood/blood');
  if (fs.existsSync(homeBin)) return homeBin;
  return 'blood';
}

export class BloodRuntimeError extends Error {
  constructor(message, details = {}) {
    super(message);
    this.name = 'BloodRuntimeError';
    this.details = details;
  }
}

/**
 * Stable contract: send a normalised FieldObservation JSON document on stdin
 * and read one AssessmentResult JSON document from stdout.
 */
export function invokeBloodAssessment(observation, field = {}) {
  const payload = {
    field_id: String(observation.fieldId ?? ''),
    stage: String(observation.cropStage ?? ''),
    symptoms: Array.isArray(observation.symptoms)
      ? observation.symptoms.join(', ')
      : String(observation.symptoms ?? ''),
    standing_water: Boolean(observation.standingWater),
    leaf_discoloration: Array.isArray(observation.symptoms) &&
      observation.symptoms.some((s) => String(s).includes('yellow'))
      ? 'yellow'
      : '',
    soil_condition: observation.standingWater
      ? 'waterlogged'
      : String(observation.waterContext ?? ''),
    observation_type: 'scout',
    soil_description: String(field.soilDescription ?? ''),
    soil_description_source: String(field.soilDescriptionSource ?? ''),
    soil_lab_available: Boolean(field.soilLabAvailable),
    soil_lab_summary: String(field.soilLabSummary ?? ''),
    photo_count: Array.isArray(observation.photos) ? observation.photos.length : 0,
    soil_test_available: Boolean(observation.soilTestAvailable),
    soil_test_notes: String(observation.soilTestNotes ?? ''),
    standing_water_hours: Number(observation.standingWaterHours ?? 0) || 0
  };

  return invokeBloodDocument(payload, 'AssessmentResult');
}

function invokeBloodDocument(payload, contractName) {
  try {
    const stdout = execFileSync(resolveBloodBin(), ['run', 'main.blood'], {
      cwd: bloodPocDir,
      input: JSON.stringify(payload),
      encoding: 'utf8',
      env: { ...process.env, PATH: `${path.dirname(resolveBloodBin())}:${process.env.PATH || ''}` }
    });
    const parsed = JSON.parse(stdout.trim());
    if (!parsed || typeof parsed !== 'object' || typeof parsed.valid !== 'boolean') {
      throw new Error(`Blood output did not match the ${contractName} contract`);
    }
    return parsed;
  } catch (err) {
    throw new BloodRuntimeError(`Blood runtime invocation failed: ${err.message}`);
  }
}

export function invokeBloodComparison(input) {
  return invokeBloodDocument({ mode: 'compare', ...input }, 'CompareResult');
}

export function invokeBloodEvolution(input) {
  return invokeBloodDocument({ mode: 'evolution', ...input }, 'EvolutionResult');
}

export function invokeBloodIntelligence(input) {
  return invokeBloodDocument({ mode: 'intelligence', ...input }, 'IntelligenceResult');
}
