import test from 'node:test';
import assert from 'node:assert';
import { runBloodAssessment } from '../src/data/bloodAdapter.ts';

test('bloodAdapter executes successfully and returns structured assessment', () => {
  const result = runBloodAssessment({
    field_id: 'test-field',
    stage: 'V6 vegetative',
    symptoms: 'stunted growth and yellow leaves',
    standing_water: true,
    leaf_discoloration: 'yellow',
    soil_condition: 'waterlogged',
    observation_type: 'scout'
  });

  assert.strictEqual(result.valid, true);
  assert.strictEqual(result.epistemic_class, 'observed_and_farmer_reported');
  assert.ok(result.primary_hypothesis.includes('Waterlogging'));
});
