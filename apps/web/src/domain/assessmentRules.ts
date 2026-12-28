import type {
  AssessmentHypothesis,
  EvidenceItem,
  FieldAssessment,
  FieldObservation,
  FieldRecord,
} from './models';
import {
  CROP_STAGE_LABELS,
  SYMPTOM_LABELS,
  WATER_CONTEXT_LABELS,
} from './models';

export function assessFieldObservation(
  field: FieldRecord,
  observation: FieldObservation,
): FieldAssessment {
  const observedAndReported: EvidenceItem[] = [
    {
      id: 'stage',
      text: `Crop stage: ${CROP_STAGE_LABELS[observation.cropStage]}`,
      tag: 'Farmer-reported',
    },
    {
      id: 'water-context',
      text: `Field moisture context: ${WATER_CONTEXT_LABELS[observation.waterContext]}`,
      tag: 'Farmer-reported',
    },
    {
      id: 'standing-water',
      text: observation.standingWater
        ? `Standing water reported${
            observation.standingWaterHours
              ? ` (~${observation.standingWaterHours} hours)`
              : ' (duration not quantified)'
          }`
        : 'No standing water reported at surface',
      tag: 'Farmer-reported',
    },
  ];

  if (observation.symptoms.length > 0) {
    observedAndReported.push({
      id: 'symptoms',
      text: `Visible symptoms noted: ${observation.symptoms
        .map((s) => SYMPTOM_LABELS[s])
        .join('; ')}`,
      tag: 'Observed',
    });
  } else {
    observedAndReported.push({
      id: 'no-symptoms',
      text: 'No visible foliage symptoms selected in scout entry.',
      tag: 'Observed',
    });
  }

  if (observation.notes.trim().length > 0) {
    observedAndReported.push({
      id: 'notes',
      text: `Scout note: "${observation.notes.trim()}"`,
      tag: 'Farmer-reported',
    });
  }

  if (observation.photos.length > 0) {
    observedAndReported.push({
      id: 'photos',
      text: `${observation.photos.length} field photo(s) attached locally for visual record only (not analyzed by an AI model and not proof of root/soil state).`,
      tag: 'Observed',
    });
  }

  const measuredEvidence: EvidenceItem[] = [];
  if (observation.soilTestAvailable || field.soilLabAvailable) {
    measuredEvidence.push({
      id: 'soil-test',
      text:
        observation.soilTestNotes?.trim() ||
        field.soilLabSummary?.trim() ||
        'Soil test marked available, but numeric pH/NPK/Zn values were not entered.',
      tag: 'Measured',
    });
  } else {
    measuredEvidence.push({
      id: 'no-soil-lab',
      text: 'No soil lab report, EC/pH reading, or plant tissue assay recorded.',
      tag: 'Missing',
    });
  }

  const missingEvidence: EvidenceItem[] = [];
  if (!observation.soilTestAvailable && !field.soilLabAvailable) {
    missingEvidence.push({
      id: 'miss-soil',
      text: 'Laboratory soil N, P, K, Zn, and soil pH/EC measurements.',
      tag: 'Missing',
    });
  }
  if (observation.standingWater && !observation.standingWaterHours) {
    missingEvidence.push({
      id: 'miss-water-duration',
      text: 'Exact duration (hours/days) that water has remained ponded in the root zone.',
      tag: 'Missing',
    });
  }
  missingEvidence.push({
    id: 'miss-root-check',
    text: 'Direct physical root & crown check (whether roots are firm/white vs brown/water-soaked).',
    tag: 'Missing',
  });
  if (!observation.symptoms.includes('whorl_feeding_frass')) {
    missingEvidence.push({
      id: 'miss-whorl',
      text: 'Close whorl & leaf-underside inspection for larvae, frass, or fungal sporulation.',
      tag: 'Missing',
    });
  }
  missingEvidence.push({
    id: 'miss-fertilizer-log',
    text: 'Verified date and dose of basal/top-dress nutrients applied before symptoms appeared.',
    tag: 'Missing',
  });

  const hypotheses: AssessmentHypothesis[] = [];
  const nextChecks = new Set<string>();

  const hasYellowing = observation.symptoms.includes('lower_leaf_yellowing');
  const hasUpperBanding = observation.symptoms.includes('upper_leaf_banding');
  const hasWiltingWet = observation.symptoms.includes('wilting_wet_soil');
  const hasStunting = observation.symptoms.includes('patchy_stunting');
  const hasLesions = observation.symptoms.includes('leaf_spots_lesions');
  const hasWhorlFeeding = observation.symptoms.includes('whorl_feeding_frass');

  if (observation.standingWater && (hasYellowing || hasWiltingWet || hasStunting)) {
    hypotheses.push({
      id: 'hyp-waterlogging',
      title: 'Waterlogging-induced root hypoxia and impaired nutrient uptake',
      priority: 'Primary investigation',
      tag: 'Inferred',
      rationale:
        'Standing water displaces soil pore oxygen around young maize roots, reducing active nitrogen and micronutrient uptake and producing lower-leaf yellowing or wet-soil wilting.',
      supportingSignals: [
        'Standing water reported at the field surface',
        hasYellowing ? 'Lower/older leaf yellowing reported' : 'Stunting or wet-soil wilting reported',
        `Stage ${CROP_STAGE_LABELS[observation.cropStage]} is sensitive to prolonged ponding`,
      ],
      contradictingOrMissing: [
        'Direct root-cortex inspection not yet recorded',
        'No measured soil aeration, redox, or subsurface moisture reading',
      ],
    });
    nextChecks.add(
      'Check bund/furrow drainage outlets first and observe whether surface water clears within 24 hours.',
    );
    nextChecks.add(
      'Gently dig 2–3 affected edge plants to inspect root color and firmness (white/firm vs brown/soft) before assuming nutrient deficiency alone.',
    );
  }

  if (hasYellowing) {
    hypotheses.push({
      id: 'hyp-nitrogen',
      title: observation.standingWater
        ? 'Possible nitrogen leaching or secondary deficiency under wet soil'
        : 'Possible nitrogen limitation or root-uptake constraint',
      priority: observation.standingWater ? 'Secondary differential' : 'Primary investigation',
      tag: 'Inferred',
      rationale:
        'Yellowing starting on older/lower maize leaves is consistent with mobile nitrogen remobilization, but leaf color alone cannot separate soil nitrogen depletion from waterlogged root dysfunction.',
      supportingSignals: ['Yellowing reported on lower/older leaves'],
      contradictingOrMissing: [
        'No soil test or Soil Health Card N measurement recorded',
        'Leaf yellowing pattern (V-shaped midrib tip vs uniform pale patch) needs closer confirmation',
      ],
    });
    nextChecks.add(
      'Inspect whether yellowing forms a V-shape down the midrib of oldest leaves, and wait until standing water drains before considering any top-dress fertilizer decision.',
    );
  }

  if (hasUpperBanding || hasStunting) {
    hypotheses.push({
      id: 'hyp-zinc',
      title: 'Possible micronutrient constraint (e.g., zinc deficiency in calcareous Bihar soils)',
      priority: 'Secondary differential',
      tag: 'Inferred',
      rationale:
        'Pale bands on emerging whorl leaves or stunted internodes can occur where zinc availability is low or blocked by high soil pH or cold/wet soil, though visual symptoms overlap with early stress.',
      supportingSignals: [
        hasUpperBanding ? 'Pale/yellow bands on young whorl leaves' : 'Patchy stunting noted',
      ],
      contradictingOrMissing: [
        'No measured soil pH or DTPA-extractable zinc test recorded',
      ],
    });
    nextChecks.add(
      'Check Soil Health Card or block lab availability for soil pH and zinc status before purchasing micronutrient inputs.',
    );
  }

  if (hasWhorlFeeding || hasLesions) {
    hypotheses.push({
      id: 'hyp-biotic',
      title: 'Possible biotic foliar injury (whorl pest feeding or foliar lesion stress)',
      priority: hasWhorlFeeding ? 'Primary investigation' : 'Secondary differential',
      tag: 'Inferred',
      rationale:
        'Ragged whorl tissue or discrete leaf lesions require direct physical confirmation in the whorl and leaf underside rather than inferring from color change.',
      supportingSignals: [
        hasWhorlFeeding ? 'Ragged whorl leaves or frass reported' : 'Leaf spots/lesions reported',
      ],
      contradictingOrMissing: [
        'No confirmed insect specimen, egg mass count, or lesion close-up check logged',
      ],
    });
    nextChecks.add(
      'Open 10 sampled whorls across the plot in daylight to confirm whether live larvae/fresh frass or fungal lesions are actually present; consult local KVK before any spray.',
    );
  }

  if (observation.waterContext === 'rainfed_dry_spell' && !observation.standingWater) {
    hypotheses.push({
      id: 'hyp-moisture-deficit',
      title: 'Moisture-deficit stress restricting nutrient transport',
      priority: 'Primary investigation',
      tag: 'Inferred',
      rationale:
        'Extended dry periods reduce mass flow of water and nitrate to roots even when nutrients exist in soil.',
      supportingSignals: ['Dry spell (>7 days no rain) reported'],
      contradictingOrMissing: ['No gravimetric or tensiometer soil moisture measurement'],
    });
    nextChecks.add(
      'Check soil moisture at 10–15 cm depth by hand feel before scheduling irrigation.',
    );
  }

  if (hypotheses.length === 0) {
    hypotheses.push({
      id: 'hyp-baseline',
      title: 'Insufficient symptom signals for targeted differential',
      priority: 'Watch item',
      tag: 'Inferred',
      rationale:
        'Current entry contains baseline context without acute foliar or waterlogging stress markers.',
      supportingSignals: ['Baseline scout observation recorded'],
      contradictingOrMissing: ['Routine repeat observation needed after weather or irrigation changes'],
    });
    nextChecks.add(
      'Walk a W-pattern across 10–15 plants and record any emerging lower-leaf color shift, whorl damage, or ponding after rain.',
    );
  }

  nextChecks.add(
    'Log a follow-up entry in 48–72 hours noting what physically changed (water level, new leaf growth, root check) before drawing conclusions.',
  );

  return {
    observationId: observation.id,
    generatedAt: new Date().toISOString(),
    engineMode: 'Deterministic Bihar Maize Rules v1 (no live AI vision model)',
    priorityDisclaimer:
      'Priority levels indicate investigation order under deterministic field rules — NOT a calibrated statistical probability or confirmed diagnosis.',
    prescriptiveGuardrail:
      'VYORA does not prescribe fertilizers, zinc doses, or pesticides from leaf color or photos alone. Verify root-zone drainage, physical plant cues, and soil test/KVK guidance first.',
    observedAndReported,
    measuredEvidence,
    missingEvidence,
    hypotheses,
    conservativeNextInvestigations: Array.from(nextChecks),
  };
}
