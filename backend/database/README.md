# Demo registrar account

The Demo Sandbox registrar account is:

- Email: `registrar@university.edu`
- Password: `Registrar123!`
- Role: `registrar`

To safely create or update this account in Supabase without deleting existing data,
run `database/upsert_demo_registrar.sql` in the Supabase SQL editor.
The statement uses `ON CONFLICT (email) DO UPDATE` and only updates the password hash,
role, and active status for that existing or newly inserted account.
