#!/usr/bin/env bash
# Run on the SERVER as root: sets a new password for the SUPER_ADMIN account in every shop database.
# The password is typed by the owner (hidden), is never stored in a file or shown, only its bcrypt hash is saved.
#   bash /srv/shop/app/deploy/set-admin-password.sh          (DRY=1 only checks that every database is reachable)
set -euo pipefail
cd /srv/shop/app/apps/api
export DBPW="$(grep '^DB_PASSWORD=' /srv/shop/secrets.env | tail -1 | cut -d= -f2-)"
export DRY="${DRY:-}"
NEWPW=""
if [ -z "$DRY" ]; then
  read -rsp "New admin password: " NEWPW; echo
  read -rsp "Type it again:      " AGAIN; echo
  [ "$NEWPW" = "$AGAIN" ] || { echo "The two do not match. Nothing was changed."; exit 1; }
  [ "${#NEWPW}" -ge 8 ] || { echo "At least 8 characters. Nothing was changed."; exit 1; }
fi
export NEWPW
node --input-type=module - <<'JS'
import bcrypt from "bcryptjs";
import pg from "pg";
import fs from "node:fs";
const { stores } = JSON.parse(fs.readFileSync("/srv/shop/app/stores.json", "utf8"));
const hash = process.env.DRY ? null : await bcrypt.hash(process.env.NEWPW, 12);
for (const s of stores) {
  const db = new pg.Client({ host: "127.0.0.1", user: "shop", password: process.env.DBPW, database: s.database });
  try {
    await db.connect();
    const r = hash ? await db.query("UPDATE users SET password_hash = $1 WHERE role = 'SUPER_ADMIN'", [hash])
      : await db.query("SELECT 1 FROM users WHERE role = 'SUPER_ADMIN'");
    console.log(`${s.name}: ${r.rowCount} admin account ${hash ? "updated" : "found"}`);
  } catch (e) { console.log(`${s.name}: FAILED (${e.message})`); process.exitCode = 1; }
  finally { await db.end().catch(() => {}); }
}
JS
