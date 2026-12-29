#!/usr/bin/env bash
# Banc local des relais (jamais la prod).   tests/banc/banc.sh up | base | down
#   up   : démarre API locale (127.0.0.1:3297) + faux Uselee (127.0.0.1:3296) et recopie la base
#   base : recopie mykeyz-v2 → mykeyz_relais (la base de référence n'est jamais modifiée) + comptes de test
set -euo pipefail
cd "$(dirname "$0")"
set -a; . /root/mongo/.env; set +a
DB=mykeyz_relais
base() {
  docker exec -e U="$MONGO_USER" -e P="$MONGO_PASSWORD" db sh -c "mongosh --quiet -u \"\$U\" -p \"\$P\" --authenticationDatabase admin $DB --eval 'db.dropDatabase()' >/dev/null; mongodump --quiet -u \"\$U\" -p \"\$P\" --authenticationDatabase admin --db mykeyz-v2 --excludeCollection=log --excludeCollection=scraper --excludeCollection=authorization --archive | mongorestore --quiet -u \"\$U\" -p \"\$P\" --authenticationDatabase admin --archive --nsFrom='mykeyz-v2.*' --nsTo='$DB.*'"
  local hash; hash=$(docker exec mykeyz-relais-php php -r 'echo password_hash("Relais-Local-2026", PASSWORD_BCRYPT);')
  docker exec -i -e U="$MONGO_USER" -e P="$MONGO_PASSWORD" db sh -c "mongosh --quiet -u \"\$U\" -p \"\$P\" --authenticationDatabase admin $DB" <<JS | grep -o 'comptes ok'
const now = Math.floor(Date.now() / 1000), h = '$hash', droits = [2,3,4,5,6,13,14,15,18,19,23,27,24,8];
const u = (id, prenom, nom, role, tel, vus, extra = {}) => db.user.insertOne({ id, prenom, nom, email: prenom.toLowerCase() + id + '@relais.local', password: h, telephone: tel, role_id: role, status_id: 1, acl: droits, user_id: vus, env_id: [1], current_env: 1, status: 1, date_create: now, date_update: now, ...extra });
const equipe = [9001, 9002, 9003, 9004, 9005, 9006, 9007, 9009];
u(9001, 'Alice', 'Auteur', 2, '+972500000101', equipe);
u(9002, 'Bruno', 'Dest', 2, '050-000 0102', [9002]);
u(9003, 'Chloe', 'Inactive', 2, '+972500000103', [9003], { status_id: 2 });
u(9004, 'Denis', 'Sanstel', 2, '0', [9004]);
u(9005, 'Eve', 'Sansdroit', 2, '+972500000105', [9005, 9002]);
u(9006, 'Franck', 'Admin', 1, '+972500000106', [...equipe, 9008], { env_id: [1, 2] });
u(9007, 'Bruno', 'Homonyme', 2, '+33612345107', [9007]);
u(9008, 'Gaelle', 'Cachee', 2, '+972500000108', [9008]);
u(9009, 'Hugo', 'Quota', 2, '0102030405', [9009, 9002]);
const c = (id, user, nom) => db.contact.insertOne({ id, prenom: 'Client', nom, user_id: user, old_user: [], env_id: 1, categorie_id: 1, status_id: 1, status: 1, date_create: now, date_update: now });
c(990001, 9001, 'Prive-Alice'); c(990002, 9002, 'De-Bruno'); c(990003, 9008, 'De-Gaelle');
db.agenda.insertOne({ id: 990001, user_id: 9001, data: { titre: 'RDV notaire', date: '2027-02-01', heure: '10:00', categorie_id: 1 }, status: 1 });
db.uselee_config.insertOne({ id: 1, token: 'jeton-local-relais', enabled: true, inbound_key: 'x', status: 1 });
print('comptes ' + 'ok');
JS
}
case "${1:-up}" in
  up) umask 077; printf 'MONGO_USER=%s\nMONGO_PASSWORD=%s\n' "$MONGO_USER" "$MONGO_PASSWORD" > .env
      docker compose up -d --quiet-pull
      for _ in $(seq 1 40); do [ "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3297/relais/resume)" = 401 ] && break; sleep 0.5; done
      base ;;
  base) base ;;
  down) docker compose down ;;
  *) sed -n 2,5p "$0"; exit 1 ;;
esac
