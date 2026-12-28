import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const bloodPocDir = path.resolve(__dirname, '../../../../services/blood-poc');
export const bloodBin = process.env.BLOOD_BIN || '/Users/ny/.local/blood/blood';

export interface BloodObservation {
  field_id: string;
  stage: string;
  symptoms: string;
  standing_water: boolean;
  leaf_discoloration: string;
  soil_condition: string;
  observation_type: string;
  soil_description?: string;
  soil_description_source?: string;
  soil_lab_available?: boolean;
  soil_lab_summary?: string;
  photo_count?: number;
  soil_test_available?: boolean;
  soil_test_notes?: string;
  standing_water_hours?: number;
}

export interface BloodAssessmentResult {
  valid: boolean;
  engine_version: string;
  epistemic_class: string;
  primary_hypothesis: string;
  supporting_evidence: string;
  contradicting_evidence: string;
  missing_evidence: string;
  recommendation: string;
  hypotheses: Array<Record<string, unknown>>;
  evidence: Array<Record<string, unknown>>;
  missing_information: string[];
  recommendations: string[];
  root_zone_layers: Array<Record<string, unknown>>;
  error: string;
}

export function runBloodAssessment(observation: Partial<BloodObservation> & { field_id: string; stage: string; symptoms: string; standing_water: boolean; leaf_discoloration: string; soil_condition: string; observation_type: string }): BloodAssessmentResult {
  const payload: BloodObservation = {
    soil_description: '',
    soil_description_source: '',
    soil_lab_available: false,
    soil_lab_summary: '',
    photo_count: 0,
    soil_test_available: false,
    soil_test_notes: '',
    standing_water_hours: 0,
    ...observation
  };
  const res = execFileSync(bloodBin, ['run', 'main.blood'], {
    cwd: bloodPocDir,
    input: JSON.stringify(payload),
    encoding: 'utf8',
    env: { ...process.env, PATH: `/Users/ny/.local/blood:${process.env.PATH || ''}` }
  });
  return JSON.parse(res.trim());
}
