const DAY_NAMES = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

const DAY_ALIASES = new Map([
  ["sunday", 0], ["sun", 0], ["الاحد", 0], ["احد", 0],
  ["monday", 1], ["mon", 1], ["الاثنين", 1], ["اثنين", 1], ["الاتنين", 1], ["اتنين", 1],
  ["tuesday", 2], ["tue", 2], ["tues", 2], ["الثلاثاء", 2], ["ثلاثاء", 2],
  ["wednesday", 3], ["wed", 3], ["الاربعاء", 3], ["اربعاء", 3],
  ["thursday", 4], ["thu", 4], ["thur", 4], ["thurs", 4], ["الخميس", 4], ["خميس", 4],
  ["friday", 5], ["fri", 5], ["الجمعة", 5], ["جمعة", 5],
  ["saturday", 6], ["sat", 6], ["السبت", 6], ["سبت", 6]
]);

const normalizeToken = (token) => String(token)
  .normalize("NFKC")
  .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
  .replace(/[إأآ]/g, "ا")
  .toLowerCase();

const getDayKeys = (value) => {
  if (value == null || value === "") return [];
  if (Array.isArray(value)) return value.flatMap(getDayKeys);

  const raw = String(value).trim();
  if (/^[1-7]+$/.test(raw)) {
    return [...new Set(raw.split("").map(day => String(Number(day) - 1)))];
  }

  const compact = raw.toUpperCase().replace(/[\s,،/\\|+&-]+/g, "");
  const legacyPatterns = {
    MWF: ["1", "3", "5"],
    TR: ["2", "4"],
    TTH: ["2", "4"]
  };
  if (legacyPatterns[compact]) return legacyPatterns[compact];

  const tokens = raw.split(/[,\u060C;؛/\\|+&\s-]+/).filter(Boolean);
  return [...new Set(tokens.map((token) => {
    if (/^[1-7]$/.test(token)) return String(Number(token) - 1);
    const normalized = normalizeToken(token);
    const day = DAY_ALIASES.get(normalized);
    return day === undefined ? `other:${normalized}` : String(day);
  }))];
};

const formatDays = (value) => {
  const raw = String(value ?? "").trim();
  if (!raw) return "غير محدد";

  const keys = getDayKeys(value);
  if (keys.length && keys.every(key => /^\d$/.test(key))) {
    return keys
      .map(Number)
      .sort((left, right) => left - right)
      .map(day => DAY_NAMES[day])
      .join("، ");
  }
  return raw;
};

const parseTimeSeconds = (value) => {
  const match = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d)(?:\.(\d+))?)?$/.exec(String(value));
  if (!match) return null;
  return Number(match[1]) * 3600 +
    Number(match[2]) * 60 +
    Number(match[3] || 0) +
    Number(match[4] ? `0.${match[4]}` : 0);
};

const hasTimeConflict = (newSection, existingSection) => {
  if (!newSection.start_time || !newSection.end_time ||
      !existingSection.start_time || !existingSection.end_time) {
    return false;
  }
  const newDays = new Set(getDayKeys(newSection.days));
  const sharesDay = getDayKeys(existingSection.days).some(day => newDays.has(day));
  if (!sharesDay) return false;

  const newStart = parseTimeSeconds(newSection.start_time);
  const newEnd = parseTimeSeconds(newSection.end_time);
  const existingStart = parseTimeSeconds(existingSection.start_time);
  const existingEnd = parseTimeSeconds(existingSection.end_time);
  return newStart !== null &&
    newEnd !== null &&
    existingStart !== null &&
    existingEnd !== null &&
    newStart < existingEnd &&
    existingStart < newEnd;
};

module.exports = { formatDays, getDayKeys, hasTimeConflict };
