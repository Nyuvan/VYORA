import type {
  FieldHistoryEntry,
  FieldRecord,
  HistoryDiffSummary,
  SymptomId,
} from './models';
import { SYMPTOM_LABELS, SYMPTOM_LABELS_HI } from './models';

function symptomName(id: SymptomId, language: Language): string {
  return language === 'hi' ? SYMPTOM_LABELS_HI[id] : SYMPTOM_LABELS[id];
}
import type { Language } from '../i18n';

const H = {
  initial: (lang: Language, title: string) =>
    lang === 'hi' ? `पहली प्रविष्टि दर्ज हुई: "${title}"।` : `Initial entry recorded: "${title}".`,
  latest: (lang: Language, kind: string, title: string) =>
    lang === 'hi' ? `नवीनतम फ़ॉलो-अप (${kind}): "${title}"।` : `Latest follow-up (${kind}): "${title}".`,
};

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
  language: Language = 'en',
): HistoryDiffSummary | null {
  const ordered = sortHistoryChronological(entries);
  if (ordered.length === 0) return null;

  const latest = ordered[ordered.length - 1];
  const previous = ordered.length > 1 ? ordered[ordered.length - 2] : undefined;

  const whatChanged: string[] = [];
  if (!previous) {
    whatChanged.push(H.initial(language, latest.title));
  } else {
    whatChanged.push(H.latest(language, latest.kind, latest.title));

    if (
      typeof latest.standingWaterObserved === 'boolean' &&
      typeof previous.standingWaterObserved === 'boolean' &&
      latest.standingWaterObserved !== previous.standingWaterObserved
    ) {
      whatChanged.push(
        latest.standingWaterObserved
          ? language === 'hi'
            ? 'सतह पर खड़ा पानी नया दर्ज हुआ (पहले नहीं था)।'
            : 'Surface standing water newly reported (was absent previously).'
          : language === 'hi'
            ? 'पिछली प्रविष्टि की तुलना में सतह का खड़ा पानी हट गया / नहीं है।'
            : 'Surface standing water cleared/absent compared to prior entry.',
      );
    } else if (
      typeof latest.standingWaterObserved === 'boolean' &&
      typeof previous.standingWaterObserved === 'boolean'
    ) {
      whatChanged.push(
        latest.standingWaterObserved
          ? language === 'hi'
            ? 'खड़ा पानी अभी भी मौजूद बताया गया है।'
            : 'Standing water still reported as present.'
          : language === 'hi'
            ? 'सतह पर अब भी खड़ा पानी नहीं बताया गया।'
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
          language === 'hi'
            ? `नए दिखे लक्षण: ${added.map((s) => symptomName(s, language)).join(', ')}।`
            : `Newly noted symptoms: ${added.map((s) => symptomName(s, language)).join(', ')}.`,
        );
      }
      if (cleared.length > 0) {
        whatChanged.push(
          language === 'hi'
            ? `पहले दर्ज लक्षण जो नवीनतम फ़ॉलो-अप में नहीं चुने गए: ${cleared
                .map((s) => symptomName(s, language))
                .join(', ')}।`
            : `Previously noted symptoms not selected in latest follow-up: ${cleared
                .map((s) => symptomName(s, language))
                .join(', ')}.`,
        );
      }
      if (added.length === 0 && cleared.length === 0) {
        whatChanged.push(
          language === 'hi'
            ? 'बताए गए लक्षणों की सूची पिछली प्रविष्टि से नहीं बदली।'
            : 'Reported symptom checklist unchanged since previous entry.',
        );
      }
    }

    if (latest.actionTaken?.trim()) {
      whatChanged.push(
        language === 'hi'
          ? `दर्ज किया गया कार्य: ${latest.actionTaken.trim()}`
          : `Action logged: ${latest.actionTaken.trim()}`,
      );
    }
  }

  const whatRemainsUnknown: string[] = [];
  if (!field.soilLabAvailable) {
    whatRemainsUnknown.push(
      language === 'hi'
        ? 'मिट्टी के प्रयोगशाला माप (N, Zn, pH और EC) उपलब्ध नहीं हैं।'
        : 'Laboratory soil N, Zn, pH, and EC measurements remain unavailable.',
    );
  }
  if (!latest.measuredFollowUp?.trim()) {
    whatRemainsUnknown.push(
      language === 'hi'
        ? 'नवीनतम फ़ॉलो-अप में पौधे/जड़ का कोई संख्यात्मक माप दर्ज नहीं है।'
        : 'No quantitative plant/root measurement logged in latest follow-up.',
    );
  }
  whatRemainsUnknown.push(
    language === 'hi'
      ? 'नीचे के जड़-क्षेत्र में हवा की आवाजाही और जड़/सूक्ष्मजीव स्वास्थ्य किसी उपकरण से मापा नहीं गया है।'
      : 'Subsurface root-zone aeration and microbial/root health have not been measured with instruments.',
  );

  return {
    latestEntryId: latest.id,
    previousEntryId: previous?.id,
    whatChanged,
    whatRemainsUnknown,
    causalCaution:
      language === 'hi'
        ? 'समय-क्रम रिकॉर्ड केवल साथ-साथ घटने और समय दिखाते हैं। मापे गए नियंत्रण और जड़/मिट्टी के सत्यापित प्रमाण के बिना VYORA कभी नहीं कहता कि किसी कार्य से फसल सुधरी।'
        : 'Chronological logs track correlation and timing only. VYORA never claims an intervention caused crop improvement without measured controls and verified root/soil evidence.',
  };
}
