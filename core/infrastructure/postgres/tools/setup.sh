#!/bin/sh

set -a
. /run/secrets/database-credentials
set +a
set -euo pipefail

: "${PG_NAME:?PG_NAME must be set}"
: "${PG_USER:?PG_USER must be set}"
: "${PG_PASSWD:?PG_PASSWD must be set}"

PG_BIN="/usr/bin"
DATA_DIR="/var/lib/postgresql/data"
SOCKET_DIR="/run/postgresql"

mkdir -p "${SOCKET_DIR}" && chown postgres:postgres "${SOCKET_DIR}"
mkdir -p "${DATA_DIR}" && chown postgres:postgres "${DATA_DIR}"

if [ -z "$(ls -A "${DATA_DIR}")" ]; then
    echo "Initializing PostgreSQL database..."
    "${PG_BIN}/initdb" -U postgres -D "${DATA_DIR}" --locale=C.UTF-8
fi

echo "Starting PostgreSQL..."
if ! "${PG_BIN}/pg_ctl" -D "${DATA_DIR}" status >/dev/null 2>&1; then
    if ! "${PG_BIN}/pg_ctl" -D "${DATA_DIR}" -l "${DATA_DIR}/logfile" -o "-k ${SOCKET_DIR}" start; then
        echo "ERROR: Failed to start PostgreSQL. Check ${DATA_DIR}/logfile for details." >&2
        exit 1
    fi
fi

until "${PG_BIN}/pg_isready" -h "${SOCKET_DIR}"; do sleep 1; done

echo "Configuring database..."
DB_EXISTS=$(psql -h "${SOCKET_DIR}" -v ON_ERROR_STOP=1 -U postgres -v pg_name="${PG_NAME}" -tA <<-'EOSQL'
SELECT 1 FROM pg_database WHERE datname = :'pg_name';
EOSQL
)

ROLE_EXISTS=$(psql -h "${SOCKET_DIR}" -v ON_ERROR_STOP=1 -U postgres -v pg_user="${PG_USER}" -tA <<-'EOSQL'
SELECT 1 FROM pg_roles WHERE rolname = :'pg_user';
EOSQL
)

if [ "${ROLE_EXISTS}" != "1" ]; then
    psql -h "${SOCKET_DIR}" -v ON_ERROR_STOP=1 -U postgres \
        -v pg_user="${PG_USER}" \
        -v pg_passwd="${PG_PASSWD}" <<-'EOSQL'
        CREATE USER :"pg_user" WITH PASSWORD :'pg_passwd' LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
        ALTER ROLE :"pg_user" SET client_encoding = 'utf8';
        ALTER ROLE :"pg_user" SET default_transaction_isolation TO 'read committed';
        ALTER ROLE :"pg_user" SET timezone TO 'UTC';
EOSQL
fi

if [ "${DB_EXISTS}" != "1" ]; then
    psql -h "${SOCKET_DIR}" -v ON_ERROR_STOP=1 -U postgres \
        -v pg_name="${PG_NAME}" \
        -v pg_user="${PG_USER}" <<-'EOSQL'
        CREATE DATABASE :"pg_name" OWNER :"pg_user";
        GRANT ALL PRIVILEGES ON DATABASE :"pg_name" TO :"pg_user";
EOSQL
    psql -h "${SOCKET_DIR}" -v ON_ERROR_STOP=1 -U postgres -d "${PG_NAME}" \
        -v pg_user="${PG_USER}" <<-'EOSQL'
        GRANT ALL ON SCHEMA public TO :"pg_user";
        ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO :"pg_user";
        ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO :"pg_user";
EOSQL
else
    echo "Database '${PG_NAME}' already exists. Skipping creation."
fi

echo "Restarting PostgreSQL with updated configuration..."
"${PG_BIN}/pg_ctl" -D "${DATA_DIR}" stop -m fast

grep -q "^listen_addresses = '\*'" "${DATA_DIR}/postgresql.conf" || echo "listen_addresses = '*'" >> "${DATA_DIR}/postgresql.conf"
grep -q "^host all all 0.0.0.0/0 scram-sha-256" "${DATA_DIR}/pg_hba.conf" || echo "host all all 0.0.0.0/0 scram-sha-256" >> "${DATA_DIR}/pg_hba.conf"

exec "${PG_BIN}/postgres" -D "${DATA_DIR}" -k "${SOCKET_DIR}"
