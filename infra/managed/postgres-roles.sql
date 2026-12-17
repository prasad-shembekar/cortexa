\set ON_ERROR_STOP on

CREATE EXTENSION IF NOT EXISTS vector;

SELECT 'CREATE ROLE cortexa_migrate LOGIN'
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'cortexa_migrate')\gexec
SELECT 'CREATE ROLE cortexa_app LOGIN'
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'cortexa_app')\gexec

GRANT cortexa_migrate TO CURRENT_USER;
GRANT CONNECT ON DATABASE cortexa TO cortexa_migrate, cortexa_app;
GRANT USAGE, CREATE ON SCHEMA public TO cortexa_migrate;
GRANT USAGE ON SCHEMA public TO cortexa_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO cortexa_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO cortexa_app;
ALTER DEFAULT PRIVILEGES FOR ROLE cortexa_migrate IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO cortexa_app;
ALTER DEFAULT PRIVILEGES FOR ROLE cortexa_migrate IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO cortexa_app;
REVOKE cortexa_migrate FROM CURRENT_USER;
