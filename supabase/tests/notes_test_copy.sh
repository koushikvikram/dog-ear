#!/usr/bin/env bash
# Puts the LOCAL Supabase stack back to just before the notes rename (RFC 0003, PR A), with sample data:
# the six earlier migrations, two confirmed readers (reader-a@example.test, reader-b@example.test)
# and notes_test_seed.sql. Run it from anywhere in the repo, with the local stack started (supabase start).
# With --after-rename, it then applies the rename too and records it, so the copy is where PR B starts.
# With --after-features, it applies PR B's migration as well, so the copy is where PR C starts.
# It refuses to run if the CLI's API URL isn't on this machine, so it can't touch the real project.
set -euo pipefail
cd "$(dirname "$0")/../.."
after_rename=false; after_features=false
case "${1:-}" in
  --after-rename) after_rename=true ;;
  --after-features) after_rename=true; after_features=true ;;
  '') ;;
  *) echo "Usage: $0 [--after-rename | --after-features]" >&2; exit 2 ;;
esac

eval "$(supabase status -o env 2>/dev/null | grep -E '^(API_URL|SERVICE_ROLE_KEY)=')"
case "${API_URL:-}" in
  http://127.0.0.1:*|http://localhost:*) ;;
  *) echo "The local stack isn't running (API_URL='${API_URL:-}'). Run supabase start first." >&2; exit 1 ;;
esac

supabase db reset --version 20261203000000 --no-seed

for email in reader-a@example.test reader-b@example.test; do
  curl -sf -X POST "$API_URL/auth/v1/admin/users" \
    -H "apikey: $SERVICE_ROLE_KEY" -H "Authorization: Bearer $SERVICE_ROLE_KEY" -H 'Content-Type: application/json' \
    -d "{\"email\":\"$email\",\"email_confirm\":true}" > /dev/null
done

# psql inside the local database container: supabase db query takes one statement at a time.
localsql() { docker exec -i supabase_db_dog-ear psql -q -U postgres -d postgres -v ON_ERROR_STOP=1 "$@"; }
localsql < supabase/tests/notes_test_seed.sql
if $after_features; then
  for v in 20261205000000_notes_rename 20261206000000_notes_features; do
    localsql --single-transaction < supabase/migrations/$v.sql
    supabase migration repair --status applied "${v%%_*}" > /dev/null
  done
  echo "Local test copy ready: just after notes without a page (PR B), with sample data. Sign-in emails go to http://127.0.0.1:54324"
elif $after_rename; then
  localsql --single-transaction < supabase/migrations/20261205000000_notes_rename.sql
  supabase migration repair --status applied 20261205000000 > /dev/null
  echo "Local test copy ready: just after the notes rename, with sample data. Sign-in emails go to http://127.0.0.1:54324"
else
  echo "Local test copy ready: before the notes rename, with sample data. Sign-in emails go to http://127.0.0.1:54324"
fi
