import type {
  FieldHistoryEntry,
  FieldRecord,
  HistoryDiffSummary,
} from './models';
import { SYMPTOM_LABELS } from './models';

export function sortHistoryChronological(
  entries: FieldHistoryEntry[],
): FieldHistoryEntry[] {
  return [...entries].sort(
    (a, b) => new Date(a.recordedAt).getTime() - new Date(b.recordedAt).getTime(),
  );
}

export function computeHistoryDiff(
  field: FieldRecord,
  entries: FieldHistoryEntry[],
): HistoryDiffSummary | null {
  const ordered = sortHistoryChronological(entries);
  if (ordered.length === 0) return null;

  const latest = ordered[ordered.length - 1];
  const previous = ordered.length > 1 ? ordered[ordered.length - 2] : undefined;

  const whatChanged: string[] = [];
  if (!previous) {
    whatChanged.push(`Initial entry recorded: "${latest.title}".`);
  } else {
    whatChanged.push(`Latest follow-up (${latest.kind}): "${latest.title}".`);

    if (
      typeof latest.standingWaterObserved === 'boolean' &&
      typeof previous.standingWaterObserved === 'boolean' &&
      latest.standingWaterObserved !== previous.standingWaterObserved
    ) {
      whatChanged.push(
        latest.standingWaterObserved
          ? 'Surface standing water newly reported (was absent previously).'
          : 'Surface standing water cleared/absent compared to prior entry.',
      );
    } else if (
      typeof latest.standingWaterObserved === 'boolean' &&
      typeof previous.standingWaterObserved === 'boolean'
    ) {
      whatChanged.push(
        latest.standingWaterObserved
          ? 'Standing water still reported as present.'
          : 'Still no surface standing water reported.',
      );
    }

    if (latest.symptomsObserved && previous.symptomsObserved) {
      const added = latest.symptomsObserved.filter(
        (s) => !previous.symptomsObserved?.includes(s),
      );
      const cleared = previous.symptomsObserved.filter(
        (s) => !latest.symptomsObserved?.includes(s),
      );
      if (added.length > 0) {
        whatChanged.push(
          `Newly noted symptoms: ${added.map((s) => SYMPTOM_LABELS[s]).join(', ')}.`,
        );
      }
      if (cleared.length > 0) {
        whatChanged.push(
          `Previously noted symptoms not selected in latest follow-up: ${cleared
            .map((s) => SYMPTOM_LABELS[s])
            .join(', ')}.`,
        );
      }
      if (added.length === 0 && cleared.length === 0) {
        whatChanged.push('Reported symptom checklist unchanged since previous entry.');
      }
    }

    if (latest.actionTaken?.trim()) {
      whatChanged.push(`Action logged: ${latest.actionTaken.trim()}`);
    }
  }

  const whatRemainsUnknown: string[] = [];
  if (!field.soilLabAvailable) {
    whatRemainsUnknown.push('Laboratory soil N, Zn, pH, and EC measurements remain unavailable.');
  }
  if (!latest.measuredFollowUp?.trim()) {
    whatRemainsUnknown.push('No quantitative plant/root measurement logged in latest follow-up.');
  }
  whatRemainsUnknown.push(
    'Subsurface root-zone aeration and microbial/root health have not been measured with instruments.',
  );

  return {
    latestEntryId: latest.id,
    previousEntryId: previous?.id,
    whatChanged,
    whatRemainsUnknown,
    causalCaution:
      'Chronological logs track correlation and timing only. VYORA never claims an intervention caused crop improvement without measured controls and verified root/soil evidence.',
  };
}
