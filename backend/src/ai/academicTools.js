const { pool } = require("../config/db");
const { normalizeRole } = require("./skillsRegistry");

const TOOLS = [
  {
    roles: ["student", "instructor", "registrar", "admin"],
    definition: {
      type: "function",
      function: {
        name: "get_university_overview",
        description: "Returns basic system readiness and session role context.",
        parameters: {
          type: "object",
          properties: {},
          additionalProperties: false,
        },
      },
    },
    async handler(_args, context) {
      return {
        system: "university-system",
        role: context.role,
        authenticated: Boolean(context.userId),
        status: "ok",
      };
    },
  },
  {
    roles: ["student"],
    definition: {
      type: "function",
      function: {
        name: "get_my_enrolled_courses",
        description: "Returns the courses and schedule summary for the currently authenticated student.",
        parameters: {
          type: "object",
          properties: {},
          additionalProperties: false,
        },
      },
    },
    async handler(_args, context) {
      if (!context.userId) {
        return { error: "Authentication required to access student courses." };
      }

      const query = `
        SELECT c.id, c.code AS course_code, c.name AS course_name,
               sec.section_number AS section, sec.days, sec.start_time,
               sec.end_time, sec.room
        FROM students s
        JOIN enrollments e ON e.student_id = s.id
        JOIN sections sec ON sec.id = e.section_id
        JOIN courses c ON c.id = sec.course_id
        WHERE s.user_id = $1
          AND e.status = 'enrolled'
          AND e.is_active = TRUE
          AND e.deleted_at IS NULL
        ORDER BY c.code ASC
        LIMIT 30
      `;
      const { rows } = await pool.query(query, [context.userId]);
      return { scope: "own_enrollments", count: rows.length, courses: rows };
    },
  },
  {
    roles: ["student"],
    definition: {
      type: "function",
      function: {
        name: "get_my_attendance_summary",
        description: "Returns attendance counts grouped by status for the authenticated student.",
        parameters: {
          type: "object",
          properties: {
            courseId: {
              type: "string",
              description: "Optional course ID to filter attendance.",
            },
          },
          additionalProperties: false,
        },
      },
    },
    async handler(args, context) {
      if (!context.userId) {
        return { error: "Authentication required to access attendance." };
      }

      const params = [context.userId];
      let filterSql = "";

      if (args?.courseId) {
        params.push(args.courseId);
        filterSql = " AND sec.course_id = $2";
      }

      const query = `
        SELECT ar.status, COUNT(*)::int AS total
        FROM attendance_records ar
        JOIN students s ON s.id = ar.student_id
        JOIN attendance_sessions ats ON ats.id = ar.session_id
        JOIN sections sec ON sec.id = ats.section_id
        WHERE s.user_id = $1${filterSql}
        GROUP BY ar.status
        LIMIT 10
      `;
      const { rows } = await pool.query(query, params);
      return { scope: "own_attendance", summary: rows };
    },
  },
  {
    roles: ["instructor"],
    definition: {
      type: "function",
      function: {
        name: "get_instructor_sections",
        description: "Returns ONLY the sections assigned to the currently authenticated instructor.",
        parameters: {
          type: "object",
          properties: {},
          additionalProperties: false,
        },
      },
    },
    async handler(_args, context) {
      if (!context.userId) {
        return { error: "Authentication required to access sections." };
      }

      const query = `
        SELECT sec.id, c.code AS course_code, sec.section_number AS section,
               sec.room, sec.days, sec.start_time, sec.end_time
        FROM sections sec
        JOIN courses c ON c.id = sec.course_id
        JOIN instructors i ON i.id = sec.instructor_id
        WHERE i.user_id = $1
        ORDER BY c.code ASC
        LIMIT 50
      `;
      const { rows } = await pool.query(query, [context.userId]);
      return { scope: "own_sections", count: rows.length, sections: rows };
    },
  },
  {
    roles: ["registrar", "admin"],
    definition: {
      type: "function",
      function: {
        name: "get_system_sections_overview",
        description: "Returns system-wide total sections count for registrar or admin roles only.",
        parameters: {
          type: "object",
          properties: {},
          additionalProperties: false,
        },
      },
    },
    async handler(_args, context) {
      if (!context.userId) {
        return { error: "Authentication required to access system overview." };
      }

      const query = `
        SELECT COUNT(*)::int AS total_sections
        FROM sections
      `;
      const { rows } = await pool.query(query);
      return {
        scope: "system_overview",
        overview: rows[0] || { total_sections: 0 },
      };
    },
  },
];

const TOOL_MAP = new Map(TOOLS.map((t) => [t.definition.function.name, t]));

function getToolsForRole(role = "student") {
  const normalizedRole = normalizeRole(role);
  return TOOLS
    .filter((tool) => tool.roles.includes(normalizedRole))
    .map((tool) => tool.definition);
}

async function executeTool(name, argsJson, context = {}) {
  const normalizedRole = normalizeRole(context.role);
  const tool = TOOL_MAP.get(name);

  if (!tool) {
    throw new Error(`Unknown tool: ${name}`);
  }

  if (!tool.roles.includes(normalizedRole)) {
    return { error: `Role '${normalizedRole}' is not permitted to use '${name}'.` };
  }

  let parsedArgs = {};
  if (typeof argsJson === "string" && argsJson.trim()) {
    try {
      parsedArgs = JSON.parse(argsJson);
    } catch {
      return { error: "Invalid JSON arguments provided by the model." };
    }
  } else if (argsJson && typeof argsJson === "object") {
    parsedArgs = argsJson;
  }

  return tool.handler(parsedArgs, {
    ...context,
    role: normalizedRole,
  });
}

module.exports = { getToolsForRole, executeTool };