import { execFileSync } from 'node:child_process';

export const API = 'http://127.0.0.1:3297';
export const USELEE = 'http://127.0.0.1:3296';
export type Rep = { status?: boolean; data: any; [k: string]: any };

/** Commandes mongosh sur la base du banc (mykeyz_relais), identifiants lus dans le conteneur du banc. */
export function mongo(js: string): string {
  return execFileSync('bash', ['-c', 'set -a; . /root/mongo/.env; set +a; docker exec -i -e U="$MONGO_USER" -e P="$MONGO_PASSWORD" db sh -c \'mongosh --quiet -u "$U" -p "$P" --authenticationDatabase admin mykeyz_relais --eval "$(cat)"\''], { input: js, encoding: 'utf8' }).trim();
}

const jetons = new Map<string, string>();
export async function jeton(email: string): Promise<string> {
  if (!jetons.has(email)) {
    const r = await (await fetch(`${API}/authorization/create`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: 'Relais-Local-2026', plateform: 'MCP' }) })).json() as Rep;
    if (!r.status) throw new Error(`connexion ${email} : ${JSON.stringify(r)}`);
    jetons.set(email, r.data.token);
  }
  return jetons.get(email)!;
}

/** Client de l'API pour un compte de test. */
export function compte(email: string) {
  const appel = async (method: string, path: string, body?: unknown): Promise<Rep> => {
    const res = await fetch(API + path, { method, headers: { Authorization: await jeton(email), 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    const t = await res.text();
    try { return { http: res.status, ...JSON.parse(t) }; } catch { throw new Error(`${method} ${path} → ${res.status} ${t.slice(0, 500)}`); }
  };
  const get = (p: string) => appel('GET', p);
  const post = (p: string, b: unknown = {}) => appel('POST', p, b);
  return {
    get, post,
    /** aperçu puis création */
    async passer(d: Record<string, unknown>): Promise<Rep> {
      const a = await post('/relais/apercu', d);
      if (!a.status) return a;
      return post('/relais/creer', { ...d, code: a.data.code });
    },
  };
}

export const alice = compte('alice9001@relais.local');
export const bruno = compte('bruno9002@relais.local');
export const eve = compte('eve9005@relais.local');
export const franck = compte('franck9006@relais.local');
export const hugo = compte('hugo9009@relais.local');

export const uselee = {
  appels: async (): Promise<any[]> => (await fetch(`${USELEE}/__appels`)).json() as Promise<any[]>,
  vider: () => fetch(`${USELEE}/__appels`, { method: 'DELETE' }),
  mode: (mode: string, vers?: string) => fetch(`${USELEE}/__mode`, { method: 'POST', body: JSON.stringify({ mode, vers }) }),
};

/** Installe droit et réglages (comme en prod : POST /relais/config), puis donne le droit aux comptes de test autorisés. */
export async function installer(): Promise<number> {
  const r = await franck.post('/relais/config', { tpl_recu: '922100000000101', tpl_reponse: '922100000000102', installer_droit: true });
  if (!r.status) throw new Error(JSON.stringify(r));
  mongo(`db.user.updateMany({id:{$in:[9001,9006,9009]}},{$addToSet:{acl:${r.data.droit_id}}})`);
  mongo(`db.relais_verrou.deleteMany({}); db.relais.deleteMany({})`);
  await uselee.vider();
  return r.data.droit_id;
}

let n = 0;
export const demande = (extra: Record<string, unknown> = {}) => ({
  destinataire_id: 9002, titre: `Rappeler le notaire ${++n} ${Date.now()}`, demande: `Peux-tu rappeler Maître Cohen ? Dossier confidentiel ${n}.`, ...extra,
});
