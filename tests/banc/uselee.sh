#!/usr/bin/env bash
# Vrai code d'api.uselee.com + faux Meta (banc d'api.uselee, mode mock), base uselee_relais. Jamais la prod.
#   tests/banc/uselee.sh up | down      (après tests/banc/banc.sh up)
set -euo pipefail
export BENCH_DB=uselee_relais USELEE_LOCAL_TOKEN=jeton-local-relais
case "${1:-up}" in
  up) /root/MyKeyzCRMV3/scripts/uselee-seed.sh copy          # société 22, numéro simulé, jeton externe local
      /root/api.uselee.com/scripts/bench/bench.sh up mock
      docker network connect uselee-bench-net mykeyz-relais-uselee 2>/dev/null || true
      set -a; . /root/mongo/.env; set +a
      docker exec -i -e U="$MONGO_USER" -e P="$MONGO_PASSWORD" db sh -c 'mongosh --quiet -u "$U" -p "$P" --authenticationDatabase admin uselee_relais' <<'JS' >/dev/null
db.app_auth.updateOne({ token: 'jeton-local-gestion' }, { $set: { fid: 9122, user_id: 8, company_id: 22, token: 'jeton-local-gestion', ip: '127.0.0.1', type: 'user', date_expire: '2050-01-01T00:00:00+00:00', status: 1 } }, { upsert: true });
JS
      ;;
  down) docker network disconnect uselee-bench-net mykeyz-relais-uselee 2>/dev/null || true
        /root/api.uselee.com/scripts/bench/bench.sh down ;;
esac
