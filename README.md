# OD-university | Student Management System

OD-university is a full-stack academic management system for university students, instructors, registrars, and administrators. The portfolio build uses a unified RTL interface, role-based dashboards, secure cookie authentication, attendance, and grade workflows.

## Technology

- Frontend: React 19, React Router, Axios, React Bootstrap
- Backend: Node.js, Express
- Database: PostgreSQL on Supabase
- Authentication: JWT in an HttpOnly `jwt_token` cookie

## Roles

| Role | Account creation / management |
|---|---|
| `admin` | Admin-only routes create and manage administrators and full system data. |
| `registrar` | Admin or registrar can manage students, courses, sections, terms, prerequisites, and enrollment/drop operations. Registrar cannot manage admins or grade routes. |
| `instructor` | Admin creates or assigns instructor accounts and sections. An instructor manages only assigned sections. |
| `student` | Registrar or admin creates student accounts. There is no public registration route. |

The login-page demo panel contains only Registrar, Instructor, and Student quick-fill options. It is for UI/demo building only, not general registration; the buttons fill credentials only and do not create accounts or bypass backend authentication. There is no public registration route.

## Permission and Ownership Matrix

| Capability | admin | registrar | instructor | student |
|---|:---:|:---:|:---:|:---:|
| Admin account management | Yes | No | No | No |
| Students and courses | Yes | Yes | Read only in owned context | Own profile only |
| Sections and enrollment/drop | Yes | Yes | Owned sections only | Own enrollment |
| Grade management | Yes | No | Owned sections only | Own grades only |
| Create/update attendance | Yes | Yes | Owned sections only | No |
| Mark record excused | Yes | Yes | No | No |
| Read own attendance | Yes | Yes | Yes, owned students | Own record only |

Section ownership is enforced by joining `sections.instructor_id` to the authenticated instructor's user ID. A student must have an active enrollment in a section before attendance or grade operations. Student access is additionally checked against `students.user_id`.

Grades use `workflow_status` with `draft`, `submitted`, `locked`, and `published` states. Existing records are migrated to `published` to preserve compatibility. Instructors cannot modify locked or published grades. An administrator must reopen a locked or published grade through `POST /api/admin/grade/:id/reopen` with a non-empty `reason`; the reopening is recorded in `audit_logs`. Administrative and excused-attendance changes are also recorded in `audit_logs` when that table is available.

## Authentication

1. Login calls `POST /api/auth/login`; the backend trims and lowercases email, looks up the user in PostgreSQL, and verifies the password with bcrypt against `password_hash`. Invalid credentials return `401`; server failures return `500` with a user-facing message.
2. The backend sets `jwt_token` as an HttpOnly, `SameSite=Strict` cookie with `Path=/`.
3. Frontend Axios is configured with `withCredentials: true`.
4. Protected pages call `GET /api/auth/me`, which reads the session cookie or an optional Bearer fallback.
5. `/api/auth/me` returns `200` with the authoritative database user or `401` for a missing/expired/invalid session.
6. RBAC failures return `403`; missing or invalid authentication returns `401`.

Logout uses `res.clearCookie("jwt_token", ...)` with the same path and cookie options used during login.

## Running Locally

```bash
cd backend
npm install
cp .env.example .env
npm run dev
```

```bash
cd frontend
npm install
cp .env.example .env
npm start
```

Set `REACT_APP_DEMO_MODE=true` only for an approved demonstration environment. The demo panel is also shown during local CRA development or when `REACT_APP_PRESENTATION_MODE=true`. It is hidden in normal production builds by default.

## Supabase Migration 002

Migration `002_attendance_and_registrar.sql` is additive and transactional. It adds the registrar role, attendance tables, grade workflow status, and section department linkage without deleting existing data.

### Supabase SQL Editor

1. Create a database backup or point-in-time restore checkpoint.
2. Open `backend/migrations/002_attendance_and_registrar.sql`.
3. Run the complete file once in the SQL Editor.
4. Confirm that sample results are present and existing grade counts were not removed.

### Node migration runner

```bash
cd backend
node migrations/run_migration.js
```

The runner requires `DATABASE_URL` and applies the migration inside the SQL transaction. Do not rerun the seed scripts against a shared or production database unless a controlled reset is intended.

## Attendance and integrity migration 006

After migrations 002-005 have been applied, back up the database and apply `006_attendance_and_grade_integrity.sql` to the same database used by the backend:

```bash
cd backend
node migrations/run_migration.js migrations/006_attendance_and_grade_integrity.sql
```

In the Supabase SQL Editor, run the complete migration file once. It adds named `CHECK` constraints for grade ranges and section time order, and changes hard-delete behavior for grade and attendance history to `RESTRICT`. The migration uses `NOT VALID` so existing rows are not scanned or rejected during deployment; the constraints still apply to new and updated rows. Review historical rows and their foreign-key references before validating constraints manually. Do not delete related history to make validation pass.

Verification SQL:

```sql
SELECT conname, pg_get_constraintdef(oid)
FROM pg_constraint
WHERE conrelid = 'users'::regclass AND contype = 'c';

SELECT * FROM attendance_sessions LIMIT 10;
SELECT * FROM attendance_records LIMIT 10;
SELECT id, workflow_status FROM grades LIMIT 10;
```

After confirming there are no historical violations, validate the new checks as needed:

```sql
ALTER TABLE grades VALIDATE CONSTRAINT grades_midterm_range_006_check;
ALTER TABLE grades VALIDATE CONSTRAINT grades_final_range_006_check;
ALTER TABLE grades VALIDATE CONSTRAINT grades_total_range_006_check;
ALTER TABLE grades VALIDATE CONSTRAINT grades_grade_points_range_006_check;
ALTER TABLE sections VALIDATE CONSTRAINT sections_time_range_006_check;
```

The new foreign keys are immediate `RESTRICT` constraints, not deferred constraints. After confirming existing references are intact, validate them with:

```sql
ALTER TABLE grades VALIDATE CONSTRAINT grades_enrollment_delete_restrict_006;
ALTER TABLE attendance_sessions VALIDATE CONSTRAINT attendance_session_section_delete_restrict_006;
ALTER TABLE attendance_records VALIDATE CONSTRAINT attendance_record_session_delete_restrict_006;
ALTER TABLE attendance_records VALIDATE CONSTRAINT attendance_record_student_delete_restrict_006;
```

Deleting a parent with grade or attendance history is intentionally blocked.

## Testing Access

- Anonymous `GET /api/auth/me`: expect `401`.
- Student requesting `/api/admin/profile`: expect `403`.
- Instructor requesting another instructor's section or grade: expect `403`.
- Student requesting another student's `/api/attendance/students/:id/summary`: expect `403`.
- Registrar requesting grade management routes: expect `403`.

Example frontend build:

```bash
cd frontend
npm run build
```

## Deferred Academic Advisor

The academic advisor feature using Groq AI is deferred to the next phase. It is not part of the current authentication, attendance, registrar, or RBAC implementation.
