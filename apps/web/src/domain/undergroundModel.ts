import type {
  FieldAssessment,
  FieldObservation,
  FieldRecord,
  RootZoneLayer,
} from './models';

export function buildRootZoneLayers(
  field: FieldRecord,
  observation: FieldObservation,
  assessment: FieldAssessment,
): RootZoneLayer[] {
  const hasPhoto = observation.photos.length > 0;

  return [
    {
      id: 'canopy',
      label: 'Above-ground Canopy & Whorl',
      depthLabel: 'Above soil surface',
      tag: observation.symptoms.length > 0 ? 'Observed' : 'Farmer-reported',
      headline:
        observation.symptoms.length > 0
          ? `${observation.symptoms.length} foliar/growth signal(s) logged`
          : 'No foliar symptoms flagged in current entry',
      detail:
        assessment.observedAndReported
          .filter((item) => item.id === 'symptoms' || item.id === 'stage')
          .map((item) => item.text)
          .join(' • ') || 'Awaiting canopy observations.',
      epistemicWarning: hasPhoto
        ? 'Attached leaf photo is an above-ground visual record only; it cannot verify root or soil nutrient status below.'
        : 'Canopy appearance is a surface clue, not direct proof of underground cause.',
    },
    {
      id: 'surface',
      label: 'Soil Surface & Drainage Interface',
      depthLabel: '0–5 cm',
      tag: 'Farmer-reported',
      headline: observation.standingWater
        ? `Standing water reported${
            observation.standingWaterHours ? ` (~${observation.standingWaterHours}h)` : ''
          }`
        : 'No surface ponding reported',
      detail: observation.standingWater
        ? 'Farmer report indicates water accumulated on the surface; drainage rate and infiltration depth remain unmeasured.'
        : 'No ponding entered in this scout entry; infiltration rate and crusting remain unmeasured.',
      epistemicWarning:
        'Surface condition is farmer-reported context, not an instrumented moisture sensor reading.',
    },
    {
      id: 'topsoil',
      label: 'Primary Root & Rhizosphere Zone',
      depthLabel: '5–25 cm (V4–V8 active roots)',
      tag: observation.soilTestAvailable || field.soilLabAvailable ? 'Measured' : 'Inferred',
      headline:
        observation.soilTestAvailable || field.soilLabAvailable
          ? 'Partial soil test info recorded (check notes)'
          : observation.standingWater
            ? 'Inferred oxygen-stress / leaching risk (unmeasured)'
            : 'Root-zone nutrient & oxygen state unmeasured',
      detail:
        observation.soilTestAvailable || field.soilLabAvailable
          ? observation.soilTestNotes?.trim() ||
            field.soilLabSummary?.trim() ||
            'Soil test marked available; verify exact lab metrics.'
          : observation.standingWater
            ? 'Because surface water is standing, subsurface pore hypoxia and nitrate leaching are plausible hypotheses — NOT measured.'
            : 'No soil probe, redox, EC/pH, or lab N/Zn data exists for this field.',
      epistemicWarning:
        'Leaf color or a canopy photo NEVER proves what is happening inside the 5–25 cm root zone.',
    },
    {
      id: 'subsoil',
      label: 'Subsurface Profile & Root Architecture',
      depthLabel: '25–60 cm',
      tag: 'Illustrative',
      headline: 'Illustrative maize root-depth schematic',
      detail: `Soil context (${field.soilDescription}) is ${field.soilDescriptionSource}. Subsurface compaction, water table depth, and deeper root branching are shown illustratively.`,
      epistemicWarning:
        'Illustrative anatomical schematic only — actual root depth and subsoil moisture have not been excavated or measured.',
    },
  ];
}
