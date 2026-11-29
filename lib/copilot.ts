import type { Lang } from "./model.ts";
export const topics = [
  "plan",
  "forecast",
  "impact",
  "indoor",
  "constraints",
] as const;
export type Topic = (typeof topics)[number];
export const copy: Record<Lang, Record<Topic, string>> = {
  English: {
    plan: "Review each suggested change in Decision Twin. Accepting a plan saves its assumptions and estimates to your Impact Ledger.",
    forecast:
      "The outlook uses city-scale hourly values. Compare time windows and check the source label before acting.",
    impact:
      "The exposure estimate multiplies outdoor minutes by forecast PM2.5. Transport emissions use distance and mode-specific factors. Mark an action complete to include it in the ledger.",
    indoor:
      "Start by reducing indoor smoke sources. Home Air Detective can prioritize actions for your cooking setup, ventilation and budget.",
    constraints:
      "Fixed commitments keep their time and duration. The planner checks dependencies, personal schedules, transport access and daily travel cost.",
  },
  हिन्दी: {
    plan: "निर्णय ट्विन में हर सुझाव की समीक्षा करें। योजना स्वीकार करने पर उसके अनुमान इम्पैक्ट लेजर में सहेजे जाते हैं।",
    forecast:
      "पूर्वानुमान शहर के स्तर पर है। समय चुनने से पहले प्रदूषण के घंटेवार मान और डेटा स्रोत देखें।",
    impact:
      "बाहरी संपर्क का अनुमान बाहर बिताए मिनट और PM2.5 से बनता है। यात्रा उत्सर्जन दूरी और साधन पर आधारित है। पूरा किया गया काम ही लेजर के कुल में जुड़ता है।",
    indoor:
      "घर के अंदर धुएँ के स्रोत कम करने से शुरुआत करें। होम एयर डिटेक्टिव खाना पकाने, हवा की निकासी और बजट के अनुसार सुझाव देता है।",
    constraints:
      "निश्चित कामों का समय और अवधि सुरक्षित रहते हैं। योजना दूसरे काम, उपलब्ध यात्रा साधन और खर्च की सीमा जाँचती है।",
  },
  తెలుగు: {
    plan: "డెసిషన్ ట్విన్‌లో ప్రతి మార్పును పరిశీలించండి. ప్రణాళికను ఆమోదిస్తే అంచనాలు ఇంపాక్ట్ లెడ్జర్‌లో నిల్వ అవుతాయి.",
    forecast:
      "ఈ అంచనా నగర స్థాయిలో ఉంటుంది. సమయాన్ని ఎంచుకునే ముందు గంటల వారీ వివరాలు, డేటా మూలాన్ని చూడండి.",
    impact:
      "బయట గడిపిన నిమిషాలు, PM2.5 ఆధారంగా బహిరంగ కణాల ప్రభావాన్ని అంచనా వేస్తాం. ప్రయాణ దూరం, వాహనం ఆధారంగా ఉద్గారాలు లెక్కిస్తాం. పూర్తయిన చర్యలే మొత్తంలో చేరతాయి.",
    indoor:
      "ఇంటి లోపల పొగ వచ్చే మూలాలను తగ్గించండి. వంట విధానం, గాలి ప్రసరణ, బడ్జెట్‌ను బట్టి హోమ్ ఎయిర్ డిటెక్టివ్ సూచనలు ఇస్తుంది.",
    constraints:
      "స్థిరమైన పనుల సమయం, వ్యవధి మారవు. ప్రయాణ సౌకర్యం, ఖర్చు, ఇతర పనుల సమయాలను ప్రణాళిక తనిఖీ చేస్తుంది.",
  },
};
export function localTopic(s: string): Topic {
  return /indoor|cook|smoke|घर|వంట/i.test(s)
    ? "indoor"
    : /receipt|impact|carbon|exposure|उत्सर्जन|ప్రభావం/i.test(s)
      ? "impact"
      : /forecast|pollution|weather|पूर्वानुमान|కాలుష్య/i.test(s)
        ? "forecast"
        : /fixed|constraint|budget|बजट|బడ్జెట్/i.test(s)
          ? "constraints"
          : "plan";
}
export type Draft = {
  title: string;
  start: number;
  duration: number;
  outside: number;
  fixed: boolean;
};
export function validDraft(d: unknown): d is Draft {
  if (!d || typeof d !== "object") return false;
  const a = d as Draft;
  return (
    typeof a.title === "string" &&
    a.title.trim().length > 0 &&
    a.title.length <= 80 &&
    typeof a.fixed === "boolean" &&
    [a.start, a.duration, a.outside].every(Number.isInteger) &&
    a.start >= 0 &&
    a.duration > 0 &&
    a.start + a.duration <= 1440 &&
    a.outside >= 0 &&
    a.outside <= a.duration
  );
}
export function parseRoutine(s: string): Draft | null {
  const times = [
    ...s.matchAll(
      /(?<![\w.:-])(\d{1,2})(?::(\d{2})(?:\s*(am|pm))?|\s*(am|pm))\b/gi,
    ),
  ];
  const durations = [...s.matchAll(/(?<![\w.-])(\d+)\s*min(?:ute)?s?\b/gi)];
  if (times.length !== 1 || durations.length !== 1) return null;
  const [t] = times;
  const meridiem = t[3] ?? t[4];
  let h = Number(t[1]);
  const min = Number(t[2] ?? 0);
  if (h > 23 || min > 59 || (meridiem && (h < 1 || h > 12))) return null;
  if (meridiem) h = (h % 12) + (meridiem.toLowerCase() === "pm" ? 12 : 0);
  const duration = Number(durations[0][1]);
  const title =
    s
      .split(/\s+(?:at|from)\s+|\d/)[0]
      .replace(/^[\s,.-]+|[\s,.-]+$/g, "")
      .trim() || "New activity";
  const draft = {
    title: title.slice(0, 80),
    start: h * 60 + min,
    duration,
    outside: /indoor|inside/i.test(s) ? 0 : duration,
    fixed: /fixed|must|pickup/i.test(s),
  };
  return validDraft(draft) ? draft : null;
}
