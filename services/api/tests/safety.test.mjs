import test from 'node:test';
import assert from 'node:assert/strict';
import { invokeBloodAssessment } from '../bloodRunner.mjs';

const assess = (symptoms, extra = {}) => invokeBloodAssessment({
  fieldId: 'f1', cropStage: 'V6', symptoms, standingWater: false, waterContext: 'normal_moisture', ...extra
});
const text = (r) => [r.primary_hypothesis, r.recommendation, ...r.recommendations].join(' ');
const REASSURING = /continue regular scouting|no acute stress|monitoring state/i;

for (const [name, symptoms, extra] of [
  ['whorl feeding with droppings', ['whorl_feeding_frass']],
  ['wilting without yellowing', ['wilting_wet_soil']],
  ['wilting in standing water', ['wilting_wet_soil'], { standingWater: true }],
  ['leaf spots', ['leaf_spots_lesions']],
  ['leaf banding', ['upper_leaf_banding']],
  ['patchy stunting', ['patchy_stunting']],
  ['a sign the app does not know', ['something_new']]
]) {
  test(`no all-clear for ${name}`, () => {
    const r = assess(symptoms, extra);
    assert.equal(r.primary_hypothesis, 'Cannot tell from this observation');
    assert.match(r.recommendation, /agriculture expert/);
    assert.equal(r.hypotheses.length, 0);
    assert.doesNotMatch(text(r), REASSURING);
  });
}

test('missing symptoms is rejected, not treated as healthy', () => {
  const r = assess([]);
  assert.equal(r.valid, false);
  assert.doesNotMatch(text(r), REASSURING);
});

for (const [name, extra] of [['dry', {}], ['standing water', { standingWater: true }]]) {
  test(`yellowing (${name}) does not hide caterpillar signs`, () => {
    const r = assess(['lower_leaf_yellowing', 'whorl_feeding_frass'], extra);
    assert.match(r.recommendation, /not explained/);
    assert.match(r.recommendations[0], /not explained/);
    assert.ok(r.recommendations.length > 1, 'keeps the yellowing advice');
  });
}

test('plain yellowing is unchanged', () => {
  const r = assess(['lower_leaf_yellowing']);
  assert.match(r.primary_hypothesis, /nitrogen/i);
  assert.match(r.recommendation, /^Review fertilizer/);
  assert.equal(r.recommendations.length, 2);
});

test('yellowing with standing water is unchanged', () => {
  const r = assess(['lower_leaf_yellowing'], { standingWater: true });
  assert.match(r.primary_hypothesis, /Waterlogging/);
  assert.equal(r.recommendations.length, 3);
});
