import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type {
  CropStageId,
  EpistemicTag,
  SymptomId,
  WaterContextId,
} from '../domain/models';

export type Language = 'en' | 'hi';

export const LANGUAGE_STORAGE_KEY = 'vyora.language';

/** Small inline translation helper: English text first, natural Hindi second. */
export function L(language: Language, en: string, hi: string): string {
  return language === 'hi' ? hi : en;
}

function readStoredLanguage(): Language {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(LANGUAGE_STORAGE_KEY) === 'hi' ? 'hi' : 'en';
    }
  } catch {
    // Storage blocked: fall back to English for this session.
  }
  return 'en';
}

interface LanguageContextValue {
  language: Language;
  setLanguage: (language: Language) => void;
}

const LanguageContext = createContext<LanguageContextValue>({
  language: 'en',
  setLanguage: () => {},
});

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<Language>(readStoredLanguage);

  const setLanguage = useCallback((next: Language) => {
    setLanguageState(next);
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(LANGUAGE_STORAGE_KEY, next);
      }
    } catch {
      // Keep the in-memory choice when storage is unavailable.
    }
  }, []);

  useEffect(() => {
    if (typeof document !== 'undefined') document.documentElement.lang = language;
  }, [language]);

  const value = useMemo(() => ({ language, setLanguage }), [language, setLanguage]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
};

export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext);
}

export function formatDateTime(iso: string, language: Language): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat(language === 'hi' ? 'hi-IN' : 'en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(date);
  } catch {
    return date.toLocaleString();
  }
}

export function formatDate(value: string, language: Language): string {
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  const date = dateOnly
    ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]))
    : new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  try {
    return new Intl.DateTimeFormat(language === 'hi' ? 'hi-IN' : 'en-IN', {
      dateStyle: 'medium',
    }).format(date);
  } catch {
    return date.toLocaleDateString();
  }
}

export function tagLabel(tag: EpistemicTag | string, language: Language): string {
  switch (tag) {
    case 'Observed':
      return L(language, 'Observed', 'देखा गया');
    case 'Farmer-reported':
      return L(language, 'Farmer-reported', 'किसान द्वारा बताया');
    case 'Measured':
      return L(language, 'Measured', 'मापा गया');
    case 'Inferred':
      return L(language, 'Inferred', 'अनुमानित');
    case 'Illustrative':
      return L(language, 'Illustrative', 'केवल उदाहरण');
    case 'Missing':
      return L(language, 'Missing', 'जानकारी नहीं');
    default:
      return String(tag);
  }
}

const CROP_STAGE_HI: Record<CropStageId, string> = {
  VE_V2: 'VE–V2 (अंकुरण / 2 पत्तियाँ)',
  V4_V6: 'V4–V6 (शुरुआती वृद्धि / घुटने तक ऊँचाई)',
  V8_V12: 'V8–V12 (तेज़ तना वृद्धि)',
  VT_R1: 'VT–R1 (भुट्टा बनना / रेशम निकलना)',
  R2_R5: 'R2–R5 (दाना भरना / दूधिया अवस्था)',
};

export function cropStageLabel(id: CropStageId, language: Language): string {
  const en: Record<CropStageId, string> = {
    VE_V2: 'VE–V2 (Emergence / 2-leaf)',
    V4_V6: 'V4–V6 (Early vegetative / knee-high)',
    V8_V12: 'V8–V12 (Rapid stem elongation)',
    VT_R1: 'VT–R1 (Tasseling / silking)',
    R2_R5: 'R2–R5 (Grain fill / dent)',
  };
  return language === 'hi' ? CROP_STAGE_HI[id] : en[id];
}

const SYMPTOM_HI: Record<SymptomId, string> = {
  lower_leaf_yellowing: 'नीचे की पुरानी पत्तियों का पीला पड़ना',
  upper_leaf_banding: 'ऊपर की नई पत्तियों पर हल्की पीली पट्टियाँ',
  leaf_spots_lesions: 'पत्तियों पर धब्बे, लकीरें या सूखे घाव',
  whorl_feeding_frass: 'घुंघरू/भीतरी पत्तियों का कटा-फटा होना या कीड़े का मल',
  wilting_wet_soil: 'गीली मिट्टी में भी पौधा मुरझाना',
  patchy_stunting: 'खेत में अलग-अलग जगह पौधों का छोटा/कमज़ोर रहना',
};

const SYMPTOM_EN: Record<SymptomId, string> = {
  lower_leaf_yellowing: 'Yellowing on lower/older leaves',
  upper_leaf_banding: 'Pale/yellow bands on young whorl leaves',
  leaf_spots_lesions: 'Leaf spots, streaks, or dead lesions',
  whorl_feeding_frass: 'Ragged whorl leaves or insect frass',
  wilting_wet_soil: 'Wilting or drooping even in wet soil',
  patchy_stunting: 'Uneven stunted patches in field',
};

export const SYMPTOM_IDS: SymptomId[] = [
  'lower_leaf_yellowing',
  'upper_leaf_banding',
  'leaf_spots_lesions',
  'whorl_feeding_frass',
  'wilting_wet_soil',
  'patchy_stunting',
];

export function symptomLabel(id: SymptomId, language: Language): string {
  return language === 'hi' ? SYMPTOM_HI[id] : SYMPTOM_EN[id];
}

const WATER_CONTEXT_EN: Record<WaterContextId, string> = {
  heavy_rain_poor_drainage: 'Heavy rain with slow drainage',
  furrow_flood_irrigation: 'Recent furrow / flood irrigation',
  rainfed_dry_spell: 'Rainfed dry spell (>7 days no rain)',
  normal_moisture: 'Moist, well-drained soil surface',
};

const WATER_CONTEXT_HI: Record<WaterContextId, string> = {
  heavy_rain_poor_drainage: 'तेज़ बारिश और पानी की धीमी निकासी',
  furrow_flood_irrigation: 'हाल की क्यारी/नाली से सिंचाई या बहुत पानी',
  rainfed_dry_spell: 'बारिश पर निर्भर, 7 दिन से ज़्यादा सूखा',
  normal_moisture: 'नमी वाली, अच्छी निकासी वाली सतह',
};

export const WATER_CONTEXT_IDS: WaterContextId[] = [
  'heavy_rain_poor_drainage',
  'furrow_flood_irrigation',
  'rainfed_dry_spell',
  'normal_moisture',
];

export function waterContextLabel(id: WaterContextId, language: Language): string {
  return language === 'hi' ? WATER_CONTEXT_HI[id] : WATER_CONTEXT_EN[id];
}

export const CROP_STAGE_IDS: CropStageId[] = ['VE_V2', 'V4_V6', 'V8_V12', 'VT_R1', 'R2_R5'];

export const INDIAN_STATES: { value: string; en: string; hi: string }[] = [
  { value: 'Andhra Pradesh', en: 'Andhra Pradesh', hi: 'आंध्र प्रदेश' },
  { value: 'Arunachal Pradesh', en: 'Arunachal Pradesh', hi: 'अरुणाचल प्रदेश' },
  { value: 'Assam', en: 'Assam', hi: 'असम' },
  { value: 'Bihar', en: 'Bihar', hi: 'बिहार' },
  { value: 'Chhattisgarh', en: 'Chhattisgarh', hi: 'छत्तीसगढ़' },
  { value: 'Goa', en: 'Goa', hi: 'गोवा' },
  { value: 'Gujarat', en: 'Gujarat', hi: 'गुजरात' },
  { value: 'Haryana', en: 'Haryana', hi: 'हरियाणा' },
  { value: 'Himachal Pradesh', en: 'Himachal Pradesh', hi: 'हिमाचल प्रदेश' },
  { value: 'Jharkhand', en: 'Jharkhand', hi: 'झारखंड' },
  { value: 'Karnataka', en: 'Karnataka', hi: 'कर्नाटक' },
  { value: 'Kerala', en: 'Kerala', hi: 'केरल' },
  { value: 'Madhya Pradesh', en: 'Madhya Pradesh', hi: 'मध्य प्रदेश' },
  { value: 'Maharashtra', en: 'Maharashtra', hi: 'महाराष्ट्र' },
  { value: 'Manipur', en: 'Manipur', hi: 'मणिपुर' },
  { value: 'Meghalaya', en: 'Meghalaya', hi: 'मेघालय' },
  { value: 'Mizoram', en: 'Mizoram', hi: 'मिज़ोरम' },
  { value: 'Nagaland', en: 'Nagaland', hi: 'नागालैंड' },
  { value: 'Odisha', en: 'Odisha', hi: 'ओडिशा' },
  { value: 'Punjab', en: 'Punjab', hi: 'पंजाब' },
  { value: 'Rajasthan', en: 'Rajasthan', hi: 'राजस्थान' },
  { value: 'Sikkim', en: 'Sikkim', hi: 'सिक्किम' },
  { value: 'Tamil Nadu', en: 'Tamil Nadu', hi: 'तमिलनाडु' },
  { value: 'Telangana', en: 'Telangana', hi: 'तेलंगाना' },
  { value: 'Tripura', en: 'Tripura', hi: 'त्रिपुरा' },
  { value: 'Uttar Pradesh', en: 'Uttar Pradesh', hi: 'उत्तर प्रदेश' },
  { value: 'Uttarakhand', en: 'Uttarakhand', hi: 'उत्तराखंड' },
  { value: 'West Bengal', en: 'West Bengal', hi: 'पश्चिम बंगाल' },
  { value: 'Andaman and Nicobar Islands', en: 'Andaman and Nicobar Islands', hi: 'अंडमान और निकोबार द्वीपसमूह' },
  { value: 'Chandigarh', en: 'Chandigarh', hi: 'चंडीगढ़' },
  { value: 'Dadra and Nagar Haveli and Daman and Diu', en: 'Dadra and Nagar Haveli and Daman and Diu', hi: 'दादरा और नगर हवेली तथा दमन और दीव' },
  { value: 'Delhi', en: 'Delhi', hi: 'दिल्ली' },
  { value: 'Jammu and Kashmir', en: 'Jammu and Kashmir', hi: 'जम्मू और कश्मीर' },
  { value: 'Ladakh', en: 'Ladakh', hi: 'लद्दाख' },
  { value: 'Lakshadweep', en: 'Lakshadweep', hi: 'लक्षद्वीप' },
  { value: 'Puducherry', en: 'Puducherry', hi: 'पुदुचेरी' },
];

export function stateLabel(value: string, language: Language): string {
  const item = INDIAN_STATES.find((s) => s.value === value);
  if (!item) return value;
  return language === 'hi' ? item.hi : item.en;
}

export const PRIMARY_CROP_OPTIONS: { id: string; en: string; hi: string }[] = [
  { id: 'maize', en: 'Maize', hi: 'मक्का' },
  { id: 'rice', en: 'Rice / Paddy', hi: 'धान' },
  { id: 'wheat', en: 'Wheat', hi: 'गेहूँ' },
  { id: 'sugarcane', en: 'Sugarcane', hi: 'गन्ना' },
  { id: 'pulses', en: 'Pulses', hi: 'दलहन' },
  { id: 'vegetables', en: 'Vegetables', hi: 'सब्ज़ियाँ' },
  { id: 'mustard', en: 'Mustard', hi: 'सरसों' },
  { id: 'other', en: 'Other', hi: 'अन्य' },
];

export function cropOptionLabel(id: string, language: Language): string {
  const item = PRIMARY_CROP_OPTIONS.find((c) => c.id === id);
  if (!item) return id;
  return language === 'hi' ? item.hi : item.en;
}

export const FIELD_CROP_OPTIONS: { value: string; en: string; hi: string }[] = [
  { value: 'Maize', en: 'Maize', hi: 'मक्का' },
  { value: 'Rice', en: 'Rice / Paddy', hi: 'धान' },
  { value: 'Wheat', en: 'Wheat', hi: 'गेहूँ' },
  { value: 'Sugarcane', en: 'Sugarcane', hi: 'गन्ना' },
  { value: 'Pulses', en: 'Pulses', hi: 'दलहन' },
  { value: 'Vegetables', en: 'Vegetables', hi: 'सब्ज़ियाँ' },
  { value: 'Mustard', en: 'Mustard', hi: 'सरसों' },
  { value: 'Other', en: 'Other', hi: 'अन्य' },
];

export function fieldCropLabel(value: string, language: Language): string {
  const item = FIELD_CROP_OPTIONS.find((c) => c.value === value);
  if (!item) return value;
  return language === 'hi' ? item.hi : item.en;
}

export function seasonLabel(value: string, language: Language): string {
  if (value === 'Kharif') return L(language, 'Kharif', 'खरीफ');
  if (value === 'Rabi') return L(language, 'Rabi', 'रबी');
  if (value === 'Spring') return L(language, 'Spring / Zaid', 'बसंत / ज़ायद');
  return value;
}

export const BIHAR_DISTRICT_SUGGESTIONS = [
  'Araria', 'Arwal', 'Aurangabad', 'Banka', 'Begusarai', 'Bhagalpur', 'Bhojpur', 'Buxar',
  'Darbhanga', 'East Champaran', 'Gaya', 'Gopalganj', 'Jamui', 'Jehanabad', 'Kaimur',
  'Katihar', 'Khagaria', 'Kishanganj', 'Lakhisarai', 'Madhepura', 'Madhubani', 'Munger',
  'Muzaffarpur', 'Nalanda', 'Nawada', 'Patna', 'Purnia', 'Rohtas', 'Saharsa', 'Samastipur',
  'Saran', 'Sheikhpura', 'Sheohar', 'Sitamarhi', 'Siwan', 'Supaul', 'Vaishali', 'West Champaran',
];

const BLOOD_HI: Record<string, string> = {
  'Observed': 'देखा गया',
  'Farmer-reported': 'किसान द्वारा बताया',
  'Measured': 'मापा गया',
  'Inferred': 'अनुमानित',
  'Illustrative': 'केवल उदाहरण',
  'Missing': 'जानकारी नहीं',
  'Waterlogging / Root-zone hypoxia in Bihar silt loam': 'जलभराव / जड़ क्षेत्र में ऑक्सीजन की कमी (बिहार की गाद-दोमट मिट्टी)',
  'Early nitrogen deficiency': 'शुरुआती नाइट्रोजन की कमी',
  'Possible early nitrogen deficiency or transitional yellowing': 'नाइट्रोजन की शुरुआती कमी या बदलती अवस्था में पीलापन हो सकता है',
  'General crop monitoring state - no acute stress signature matched': 'फसल की सामान्य निगरानी अवस्था — किसी तीव्र तनाव के संकेत नियम से मेल नहीं खाए',
  'Cannot tell from this observation': 'इस जानकारी से कारण नहीं बताया जा सकता',
  'Do not treat this as a healthy crop. Ask an agriculture expert to check the plant.': 'फसल को स्वस्थ न मानें। किसी कृषि विशेषज्ञ से पौधे की जाँच कराएँ।',
  'Some reported signs are not explained by this assessment. Ask an agriculture expert to check the plant.': 'बताए गए कुछ लक्षण इस आकलन से स्पष्ट नहीं होते। किसी कृषि विशेषज्ञ से पौधे की जाँच कराएँ।',
  'A check by an agriculture expert of the reported signs.': 'बताए गए लक्षणों की कृषि विशेषज्ञ द्वारा जाँच।',
  'The observation was recorded, but no rule explains the reported signs.': 'अवलोकन दर्ज हुआ, पर कोई नियम बताए गए लक्षणों को स्पष्ट नहीं करता।',
  'Standing water reported / soil condition indicates excess moisture alongside foliar yellowing.': 'खड़ा पानी बताया गया / मिट्टी में ज़्यादा नमी दिखती है और साथ में पत्तियाँ पीली हैं।',
  'None reported.': 'कोई विरोधी संकेत नहीं बताया गया।',
  'Root inspection depth and lateral root hair coloration (white vs brown).': 'जड़ों की जाँच की गहराई और सहायक जड़ों के बालों का रंग (सफ़ेद या भूरा)।',
  'Ensure field drainage channels are cleared; avoid nitrogen top-dressing until oxygenation improves; inspect root structure at 15-30cm.': 'खेत की निकासी नालियाँ साफ़ करें; जब तक जड़ क्षेत्र में हवा की आवाजाही न सुधरे तब तक ऊपर से नाइट्रोजन न डालें; 15–30 सेमी गहराई पर जड़ों की बनावट देखें।',
  'Standing water or waterlogged soil together with yellowing supports root-zone oxygen limitation.': 'पत्तियों के पीलापन के साथ खड़ा पानी या जलभराव जड़ क्षेत्र में ऑक्सीजन की कमी की ओर इशारा करता है।',
  'Standing water reported or waterlogged soil condition reported; foliar yellowing observed.': 'खड़ा पानी या जलभराव बताया गया; पत्तियों का पीलापन देखा गया।',
  'Yellowing can also reflect nitrogen shortage, but standing water is a stronger acute signal.': 'पीलापन नाइट्रोजन की कमी से भी हो सकता है, लेकिन खड़ा पानी अधिक तात्कालिक संकेत है।',
  'Foliar yellowing observed.': 'पत्तियों का पीलापन देखा गया।',
  'Standing water points to hypoxia as the first investigation target.': 'खड़ा पानी होने पर पहले जड़ क्षेत्र में ऑक्सीजन की कमी (हाइपोक्सिया) की जाँच करें।',
  'Recent fertilizer history, soil nitrate test, and lower leaf progression.': 'हाल में डाली गई खाद, मिट्टी का नाइट्रेट परीक्षण और नीचे की पत्तियों की स्थिति।',
  'Foliar yellowing reported by scout.': 'स्काउट ने पत्तियों का पीलापन दर्ज किया।',
  'Standing water or waterlogged soil condition reported.': 'खड़ा पानी या जलभराव की स्थिति बताई गई।',
  'Exact duration of standing water.': 'पानी कितनी देर खड़ा रहा, इसकी सटीक अवधि।',
  'Ensure field drainage channels are cleared.': 'खेत की निकासी नालियाँ साफ़ करें।',
  'Avoid nitrogen top-dressing until oxygenation improves.': 'जड़ क्षेत्र में हवा की आवाजाही सुधरने तक ऊपर से नाइट्रोजन न डालें।',
  'Inspect root structure at 15-30cm.': '15–30 सेमी गहराई पर जड़ों की बनावट की जाँच करें।',
  'Yellowing without standing water points first to nitrogen status or transitional stress.': 'खड़े पानी के बिना पीलापन पहले नाइट्रोजन की स्थिति या बदलती अवस्था के तनाव की ओर इशारा करता है।',
  'Foliar yellowing noted without immediate standing water.': 'पत्तियों में पीलापन दर्ज है, तुरंत खड़ा पानी नहीं दिखा।',
  'No explicit waterlogging confirmed.': 'जलभराव की पुष्टि नहीं हुई।',
  'Review fertilizer application schedule; examine lower leaves for V-shaped yellowing starting from tips.': 'खाद देने का समय-चक्र देखें; नीचे की पत्तियों की नोक से शुरू होने वाले V-आकार के पीलेपन की जाँच करें।',
  'Review fertilizer application schedule.': 'खाद देने का समय-चक्र देखें।',
  'Examine lower leaves for V-shaped yellowing starting from tips.': 'नीचे की पत्तियों की नोक से शुरू होने वाले V-आकार के पीलेपन की जाँच करें।',
  'Recent fertilizer history': 'हाल की खाद का विवरण',
  'Soil nitrate test': 'मिट्टी का नाइट्रेट परीक्षण',
  'Lower leaf progression': 'नीचे की पत्तियों में पीलापन कैसे बढ़ रहा है',
  'Observations recorded successfully.': 'किए गए अवलोकन सफलतापूर्वक दर्ज हुए।',
  'None.': 'कोई नहीं।',
  'Specific symptom details.': 'लक्षणों का सटीक विवरण।',
  'Specific symptom details': 'लक्षणों का सटीक विवरण',
  'Continue regular scouting cycle.': 'नियमित रूप से खेत का निरीक्षण जारी रखें।',
  'No yellowing or waterlogging signature matched the deterministic rule set.': 'तय नियमों से पीलापन या जलभराव का कोई संकेत मेल नहीं खाया।',
  'Scout observation recorded.': 'स्काउट अवलोकन दर्ज हुआ।',
  'Above soil surface': 'मिट्टी की सतह के ऊपर',
  '0-5 cm': '0–5 सेमी',
  '5-25 cm (V4-V8 active roots)': '5–25 सेमी (V4–V8 सक्रिय जड़ें)',
  '25-60 cm': '25–60 सेमी',
  'Above-ground Canopy & Whorl': 'ऊपर का पौधा और भीतरी पत्तियाँ',
  'Soil Surface & Drainage Interface': 'मिट्टी की सतह और पानी की निकासी',
  'Primary Root & Rhizosphere Zone': 'मुख्य जड़ और जड़-क्षेत्र (राइज़ोस्फीयर)',
  'Subsurface Profile & Root Architecture': 'मिट्टी की गहरी परत और जड़ों की बनावट',
  'Standing water reported at soil surface': 'मिट्टी की सतह पर पानी खड़ा होने की सूचना',
  'No surface ponding reported': 'सतह पर पानी जमा होने की सूचना नहीं',
  'Partial soil test info recorded (check notes)': 'मिट्टी परीक्षण की कुछ जानकारी दर्ज है (नोट देखें)',
  'Inferred oxygen-stress / leaching risk (unmeasured)': 'अनुमानित ऑक्सीजन तनाव / पोषक तत्व बहने का जोखिम (मापा नहीं गया)',
  'Root-zone nutrient & oxygen state unmeasured': 'जड़ क्षेत्र के पोषक तत्व और ऑक्सीजन की स्थिति मापी नहीं गई',
  'Foliar/growth signals logged in scout entry': 'स्काउट प्रविष्टि में पत्ती/वृद्धि के संकेत दर्ज',
  'No foliar symptoms flagged in current entry': 'वर्तमान प्रविष्टि में पत्तियों के लक्षण नहीं चुने गए',
  'Attached leaf photo is an above-ground visual record only; it cannot verify root or soil nutrient status below.': 'संलग्न पत्ती की फ़ोटो केवल ऊपर का दृश्य रिकॉर्ड है; यह नीचे की जड़ या मिट्टी के पोषक तत्वों की पुष्टि नहीं कर सकती।',
  'Canopy appearance is a surface clue, not direct proof of underground cause.': 'पौधे का ऊपरी रूप सतही संकेत है, ज़मीन के नीचे के कारण का सीधा प्रमाण नहीं।',
  'Canopy signals come from scout-reported above-ground observation and crop stage.': 'ऊपरी संकेत स्काउट द्वारा बताए गए ज़मीन-ऊपरी अवलोकन और फसल की अवस्था से आते हैं।',
  'Farmer report indicates water accumulated on the surface; drainage rate and infiltration depth remain unmeasured.': 'किसान ने सतह पर पानी जमा होना बताया; पानी निकलने की गति और मिट्टी में जाने की गहराई मापी नहीं गई।',
  'No ponding entered in this scout entry; infiltration rate and crusting remain unmeasured.': 'इस स्काउट प्रविष्टि में पानी जमा होना दर्ज नहीं; मिट्टी में पानी जाने की गति और ऊपरी परत की कड़ाई मापी नहीं गई।',
  'Surface condition is farmer-reported context, not an instrumented moisture sensor reading.': 'सतह की स्थिति किसान द्वारा बताया संदर्भ है, किसी नमी सेंसर की माप नहीं।',
  'Soil test was marked available in the record; verify exact lab metrics in notes.': 'रिकॉर्ड में मिट्टी परीक्षण उपलब्ध बताया गया; सटीक प्रयोगशाला मान नोट में देखें।',
  'Because surface water is standing, subsurface pore hypoxia and nitrate leaching are plausible hypotheses, not measured facts.': 'सतह पर पानी खड़ा होने से मिट्टी के छिद्रों में ऑक्सीजन की कमी और नाइट्रेट बहना संभावित अनुमान हैं, मापे हुए तथ्य नहीं।',
  'No soil probe, redox, EC/pH, or lab N/Zn data exists for this field.': 'इस खेत के लिए मिट्टी की जाँच, रेडॉक्स, EC/pH या प्रयोगशाला के N/Zn आँकड़े उपलब्ध नहीं हैं।',
  'Leaf color or a canopy photo never proves what is happening inside the 5-25 cm root zone.': 'पत्ती का रंग या पौधे की फ़ोटो 5–25 सेमी जड़ क्षेत्र में क्या हो रहा है, इसका प्रमाण नहीं है।',
  'Illustrative maize root-depth schematic': 'मक्का की जड़ों की गहराई का केवल उदाहरण चित्र',
  'Soil context is recorded as farmer-reported or measured; subsurface structure is illustrative.': 'मिट्टी का विवरण किसान द्वारा बताया या मापा गया है; नीचे की बनावट केवल उदाहरण है।',
  'Subsurface compaction, water table depth, and deeper root branching are shown illustratively.': 'नीचे की मिट्टी का दबाव, भूजल स्तर की गहराई और गहरी जड़ों की शाखाएँ केवल उदाहरण के रूप में दिखाई गई हैं।',
  'Illustrative anatomical schematic only; actual root depth and subsoil moisture have not been excavated or measured.': 'यह केवल उदाहरण चित्र है; असली जड़ों की गहराई और नीचे की मिट्टी की नमी खोदकर या मापकर नहीं देखी गई।',
  'stage and symptoms required': 'फसल की अवस्था और दिखने वाले लक्षण ज़रूरी हैं',
  'Provide valid crop stage and observable symptoms before assessment.': 'मूल्यांकन से पहले फसल की सही अवस्था और दिखने वाले लक्षण दर्ज करें।',
  'crop stage': 'फसल की अवस्था',
  'observable symptoms': 'दिखने वाले लक्षण',
};

/** Presentation-only lookup for canonical Blood output; unknown strings fall back to English. */
export function translateBloodText(text: string, language: Language): string {
  if (language !== 'hi' || !text) return text;
  return BLOOD_HI[text] ?? text;
}
