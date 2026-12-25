CREATE EXTENSION IF NOT EXISTS pgcrypto;

INSERT INTO users (
  full_name,
  email,
  password_hash,
  role,
  phone,
  address,
  status
)
VALUES (
  'Rami Registrar',
  'registrar@university.edu',
  crypt('Registrar123!', gen_salt('bf', 10)),
  'registrar',
  '+962790001050',
  'Amman, Jordan',
  'active'
)
ON CONFLICT (email) DO UPDATE
SET
  password_hash = EXCLUDED.password_hash,
  role = 'registrar',
  status = 'active';
