const { hasTimeConflict } = require("./scheduleDays");

const parseTimeSeconds = (value) => {
  const match = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d)(?:\.\d+)?)?$/.exec(String(value));
  if (!match) return Number.NaN;
  return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3] || 0);
};

const validateSectionTimeRange = (section) => {
  const start = section.start_time == null || section.start_time === ""
    ? null
    : parseTimeSeconds(section.start_time);
  const end = section.end_time == null || section.end_time === ""
    ? null
    : parseTimeSeconds(section.end_time);

  if (start === null && end === null) return null;
  if (start === null || end === null) {
    return "يجب إدخال وقت البداية والنهاية معاً وبصيغة صحيحة";
  }
  if (Number.isNaN(start) || Number.isNaN(end)) {
    return "صيغة وقت الشعبة غير صالحة";
  }
  if (end <= start) {
    return "وقت نهاية الشعبة يجب أن يكون بعد وقت بدايتها";
  }
  return null;
};

const normalizeRoom = (room) => String(room || "").trim().toLowerCase();

const findSectionScheduleConflict = async (queryable, section, excludeId = null) => {
  const room = normalizeRoom(section.room);
  if (!section.instructor_id && !room) return null;

  const result = await queryable.query(
    `SELECT id, course_id, section_number, instructor_id, room, days, start_time, end_time
     FROM sections
     WHERE term_id = $1
       AND is_active = true
       AND deleted_at IS NULL
       AND (
         ($2::uuid IS NOT NULL AND instructor_id = $2::uuid)
         OR ($3::text IS NOT NULL
             AND LOWER(BTRIM(room)) = LOWER(BTRIM($3::text)))
       )
       AND ($4::uuid IS NULL OR id <> $4::uuid)`,
    [section.term_id, section.instructor_id || null, room || null, excludeId]
  );

  const conflicts = new Set();
  for (const existing of result.rows) {
    const sameSectionNumber =
      String(existing.course_id) === String(section.course_id) &&
      String(existing.section_number) === String(section.section_number);
    if (sameSectionNumber || !hasTimeConflict(section, existing)) continue;

    if (section.instructor_id &&
        String(existing.instructor_id) === String(section.instructor_id)) {
      conflicts.add("المدرّس");
    }
    if (room && normalizeRoom(existing.room) === room) {
      conflicts.add("القاعة");
    }
  }

  return conflicts.size
    ? `يوجد تعارض في الوقت مع ${[...conflicts].join(" و")}`
    : null;
};

module.exports = { findSectionScheduleConflict, validateSectionTimeRange };
