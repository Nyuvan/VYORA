import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { invokeBloodAssessment, bloodPocDir, BloodRuntimeError } from '../bloodRunner.mjs';

const observation = {
  fieldId: 'field-1',
  cropStage: 'V6 vegetative',
  symptoms: ['lower_leaf_yellowing'],
  standingWater: true,
  waterContext: 'heavy_rain_poor_drainage'
};

test('Blood runtime contract returns deterministic structured assessment', () => {
  const first = invokeBloodAssessment(observation);
  const second = invokeBloodAssessment(observation);
  assert.deepEqual(first, second);
  assert.equal(first.valid, true);
  assert.equal(first.engine_version, 'vyora-bihar-maize-v1');
  assert.equal(first.epistemic_class, 'observed_and_farmer_reported');
  assert.ok(first.primary_hypothesis.includes('Waterlogging'));
  assert.ok(Array.isArray(first.hypotheses));
  assert.ok(first.hypotheses.length >= 2);
  assert.ok(Array.isArray(first.evidence));
  assert.ok(Array.isArray(first.missing_information));
  assert.ok(Array.isArray(first.recommendations));
});

test('Blood runtime reports invalid observation instead of throwing', () => {
  const result = invokeBloodAssessment({
    fieldId: 'field-1',
    cropStage: '',
    symptoms: [],
    standingWater: false
  });
  assert.equal(result.valid, false);
  assert.equal(result.epistemic_class, 'invalid');
  assert.ok(result.error.includes('invalid_observation'));
});

test('Blood runtime reports structured error for malformed observation JSON', () => {
  const bloodBin = process.env.BLOOD_BIN || `${process.env.HOME}/.local/blood/blood`;
  const stdout = execFileSync(bloodBin, ['run', 'main.blood'], {
    cwd: bloodPocDir,
    input: '{bad json',
    encoding: 'utf8'
  });
  const result = JSON.parse(stdout.trim());
  assert.equal(result.valid, false);
  assert.equal(result.epistemic_class, 'invalid_json');
  assert.ok(result.error.includes('invalid_json'));
});

test('Blood runtime wraps execution failure in BloodRuntimeError', () => {
  const original = process.env.BLOOD_BIN;
  process.env.BLOOD_BIN = '/nonexistent/blood-binary';
  try {
    assert.throws(() => invokeBloodAssessment(observation), (err) => {
      assert.ok(err instanceof BloodRuntimeError);
      return true;
    });
  } finally {
    if (original === undefined) delete process.env.BLOOD_BIN;
    else process.env.BLOOD_BIN = original;
  }
});
