const getUnmetPrerequisites = async (queryable, studentId, courseId) => {
  const result = await queryable.query(
    `SELECT prerequisite.code
     FROM course_prerequisites cp
     JOIN courses prerequisite ON prerequisite.id = cp.prerequisite_course_id
     WHERE cp.course_id = $1
       AND cp.is_active = true
       AND cp.deleted_at IS NULL
       AND prerequisite.is_active = true
       AND prerequisite.deleted_at IS NULL
       AND NOT EXISTS (
         SELECT 1
         FROM enrollments e
         JOIN sections previous_section ON previous_section.id = e.section_id
         JOIN grades g ON g.enrollment_id = e.id
         WHERE e.student_id = $2
           AND previous_section.course_id = cp.prerequisite_course_id
           AND e.status IN ('enrolled', 'completed')
           AND e.is_active = true
           AND e.deleted_at IS NULL
           AND g.status = 'pass'
           AND g.workflow_status = 'published'
       )
     ORDER BY prerequisite.code`,
    [courseId, studentId]
  );
  return result.rows.map(row => row.code);
};

module.exports = { getUnmetPrerequisites };
