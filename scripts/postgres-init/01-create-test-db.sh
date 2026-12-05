#!/bin/sh
set -e

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<-EOSQL
  SELECT 'CREATE DATABASE cloudops_test OWNER ' || quote_ident('$POSTGRES_USER')
  WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'cloudops_test')\gexec
EOSQL
