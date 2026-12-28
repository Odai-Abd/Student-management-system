const ARABIC_DAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

const DAY_INDEX = new Map([
  ["sun", 0], ["sunday", 0], ["الأحد", 0], ["الاحد", 0], ["احد", 0], ["1", 0],
  ["mon", 1], ["monday", 1], ["الاثنين", 1], ["الإثنين", 1], ["اثنين", 1], ["2", 1],
  ["tue", 2], ["tues", 2], ["tuesday", 2], ["الثلاثاء", 2], ["ثلاثاء", 2], ["3", 2],
  ["wed", 3], ["wednesday", 3], ["الأربعاء", 3], ["الاربعاء", 3], ["اربعاء", 3], ["4", 3],
  ["thu", 4], ["thur", 4], ["thurs", 4], ["thursday", 4], ["الخميس", 4], ["خميس", 4], ["5", 4],
  ["fri", 5], ["friday", 5], ["الجمعة", 5], ["جمعة", 5], ["6", 5],
  ["sat", 6], ["saturday", 6], ["السبت", 6], ["سبت", 6], ["7", 6]
]);

const LEGACY_DAY_GROUPS = {
  MWF: [1, 3, 5],
  TR: [2, 4],
  TTH: [2, 4]
};

export const formatTermName = (value) => {
  if (value == null) return "";
  return String(value)
    .replace(/\b(first|1st)\s+semester\b/i, "الفصل الدراسي الأول")
    .replace(/\b(second|2nd)\s+semester\b/i, "الفصل الدراسي الثاني")
    .replace(/\b(third|3rd)\s+semester\b/i, "الفصل الدراسي الثالث")
    .replace(/\b(summer)\s+semester\b/i, "الفصل الصيفي")
    .replace(/\b(fall|autumn)\s+semester\b/i, "الفصل الدراسي الخريفي")
    .replace(/\b(spring)\s+semester\b/i, "الفصل الدراسي الربيعي")
    .trim();
};

export const formatDays = (value) => {
  if (value == null || value === "") return "غير محدد";

  const raw = Array.isArray(value) ? value.join(" ") : String(value).trim();
  if (!raw) return "غير محدد";

  const compact = raw.toUpperCase().replace(/[\s,،/\\|+&-]+/g, "");
  if (LEGACY_DAY_GROUPS[compact]) {
    return LEGACY_DAY_GROUPS[compact].map((day) => ARABIC_DAYS[day - 1]).join("، ");
  }

  const tokens = raw.split(/[,\u060C;؛/\\|+&\s-]+/).filter(Boolean);
  const parsed = tokens.map((token) => {
    const index = DAY_INDEX.get(token.toLowerCase());
    return { label: index === undefined ? token : ARABIC_DAYS[index], index };
  });

  if (parsed.every((day) => day.index !== undefined)) {
    parsed.sort((left, right) => left.index - right.index);
  }

  return [...new Set(parsed.map((day) => day.label))].join("، ");
};

export const formatGradeStatus = (value) => {
  const statuses = {
    pass: "ناجح",
    fail: "راسب",
    incomplete: "غير مكتمل"
  };
  return statuses[String(value || "").toLowerCase()] || value || "";
};
