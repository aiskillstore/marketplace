#!/bin/bash
# Local lab only. Requires an installed Odoo Community 19 source tree, PostgreSQL 16 and Python.
set -euo pipefail
umask 077
cd "$(dirname "$0")"
: "${ODOO:?absolute path to Odoo 19 source}" "${PYTHON:?absolute Python path with Odoo dependencies}"
[[ "$ODOO" == /* && "$PYTHON" == /* && -f "$ODOO/odoo-bin" ]]
for cmd in initdb pg_ctl createdb psql; do command -v "$cmd" >/dev/null; done
src=$PWD
lab=$(mktemp -d /tmp/inboxlab.XXXXXXXX)
echo "Local lab $lab"
mkdir "$lab/home" "$lab/socket" "$lab/run"
export HOME="$lab/home" PGHOST="$lab/socket" PGPORT=55539 PGUSER=emble_lab PGDATABASE=emble_inbox
unset PGSERVICE PGSERVICEFILE PGOPTIONS PGPASSWORD PGHOSTADDR PGPASSFILE ODOO_RC
initdb -D "$lab/db" --no-instructions --username="$PGUSER" --locale=C --encoding=UTF8 --auth-local=trust --auth-host=reject > "$lab/init.log"
pg_ctl -D "$lab/db" -l "$lab/server.log" -o "-c listen_addresses='' -k $PGHOST -p $PGPORT" start
trap 'pg_ctl -D "$lab/db" -m fast stop' EXIT
createdb -h "$PGHOST" -T template0 "$PGDATABASE"
run_odoo() {
    local command=$1
    shift
    "$PYTHON" -B "$ODOO/odoo-bin" "$command" -c /dev/null --no-http --max-cron-threads=0 \
      -r "$PGUSER" --db_host="$PGHOST" --db_port="$PGPORT" --addons-path="$ODOO/addons" \
      --data-dir="$lab/files" -d "$PGDATABASE" "$@"
}
cd "$lab/run"
run_odoo server -i purchase_stock --without-demo --stop-after-init > "$lab/modules.log" 2>&1
cp -R "$src/messages" .
cp "$src/review.py" .
run_odoo shell < "$src/pilot.py" > "$lab/replay.log" 2>&1
psql -X -v ON_ERROR_STOP=1 --csv -f "$src/verify.sql" > lines.csv
"$PYTHON" -B "$src/check.py" .
echo "Inspect $lab/run. PostgreSQL stops when this command exits."
