#!/bin/bash
# Runs once, when the database volume is first created.
# The app and migrations connect as `divafans`: a NON-superuser that owns the
# database (so it can create schema `app` and the trusted `citext` extension).
# `mk_app` is created here because creating roles needs privileges `divafans`
# does not have; the migration's own `create role` is then skipped.
set -euo pipefail

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  -v app_pw="$APP_DB_PASSWORD" -v db="$POSTGRES_DB" <<'SQL'
create role divafans login password :'app_pw';
create role mk_app nologin noinherit;
grant mk_app to divafans with admin option;
alter database :"db" owner to divafans;
alter schema public owner to divafans;
SQL
