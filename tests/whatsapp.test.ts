/** Modèles WhatsApp et chaîne complète MyKeyz → vrai code d'Uselee → faux Meta (tests/banc/uselee.sh up). */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { alice, bruno, demande, franck, installer, uselee } from './outils.js';

const MODELES = JSON.parse(readFileSync(new URL('../docs/relais/modeles-whatsapp.json', import.meta.url), 'utf8'));
const BANC = 'http://127.0.0.1:3204';
/** Exécute du PHP dans le banc d'api.uselee avec la vraie classe MetaTpl. */
const php = (code: string) => JSON.parse(execFileSync('docker', ['exec', '-i', 'uselee-bench', 'php'], {
  input: `<?php require '/repo/utils/Meta.php'; require '/repo/utils/MetaTpl.php'; $t = json_decode('${JSON.stringify(MODELES).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}', true); echo json_encode(${code});`, encoding: 'utf8' }));
const versMeta = (): any[] => execFileSync('docker', ['exec', 'uselee-bench', 'sh', '-c', 'cat /tmp/uselee-mock/calls.jsonl 2>/dev/null || true'], { encoding: 'utf8' })
  .split('\n').filter(Boolean).map((l) => JSON.parse(l));

before(async () => { await installer(); });
after(async () => { await uselee.vider(); });

test('MetaTpl::validate : aucun défaut sur les deux modèles « utilitaires »', () => {
  for (const k of ['relais_recu', 'relais_reponse']) {
    assert.deepEqual(php(`\\App\\Utils\\MetaTpl::validate($t['${k}'])`), []);
    assert.equal(MODELES[k].category, 'UTILITY');
    const b = MODELES[k].components[2].buttons;
    assert.deepEqual(b.map((x: any) => x.text), ['Poursuivre avec Claude', 'Poursuivre avec ChatGPT']);
  }
});

test('MetaTpl::buildSend : liens directs finissant par le numéro du relais', () => {
  const s = php(`\\App\\Utils\\MetaTpl::buildSend('972500000102', $t['relais_recu'], ['prenom_destinataire' => 'Bruno', 'prenom_auteur' => 'Alice', 'titre' => 'Clés'], ['buttons_data' => ['128', '128']])`);
  const c = s.template.components;
  assert.deepEqual(c[0].parameters.map((p: any) => [p.parameter_name, p.text]), [['prenom_destinataire', 'Bruno'], ['prenom_auteur', 'Alice'], ['titre', 'Clés']]);
  assert.deepEqual(c.slice(1).map((x: any) => [x.sub_type, x.index, x.parameters[0].text]), [['url', '0', '128'], ['url', '1', '128']]);
  const liens = MODELES.relais_recu.components[2].buttons.map((b: any) => new URL(b.url.replace('{{numero}}', '128')));
  assert.deepEqual(liens.map((u: URL) => [u.origin + u.pathname, u.searchParams.get('q')]), [
    ['https://claude.ai/new', 'Ouvre le relais MyKeyz 128'], ['https://chatgpt.com/', 'Ouvre le relais MyKeyz 128']]);
});

test('chaîne complète : modèles créés chez Uselee, refus tant que non approuvés, puis envoi, question et réponse', async () => {
  const ids: string[] = [];
  for (const k of ['relais_recu', 'relais_reponse']) {
    const r = await (await fetch(`${BANC}/meta/tpl`, { method: 'POST', headers: { Authorization: 'jeton-local-gestion', 'Content-Type': 'application/json' }, body: JSON.stringify({ phone_id: '922000000000001', tpl: MODELES[k] }) })).json() as any;
    assert.equal(r.status, true, JSON.stringify(r).slice(0, 500));
    ids.push(String(r.data.tpl.id));
  }
  await franck.post('/relais/config', { tpl_recu: ids[0], tpl_reponse: ids[1] });
  await uselee.mode('relais', 'http://uselee-bench-gw:8080/externe/wa/send');
  const statut = (id: string, status: string) => fetch(`${BANC}/__mock/admin/tpl-status`, { method: 'POST', body: JSON.stringify({ id, status }) });
  const messages = () => versMeta().filter((c) => c.method === 'POST' && c.path.endsWith('/922000000000001/messages'));
  const avant = messages().length;

  await statut(ids[0], 'PENDING');
  const refus = await alice.passer(demande());
  assert.equal(refus.data.relais.whatsapp[0].etat, 'echec');
  assert.match(refus.data.relais.whatsapp[0].erreur, /attente de validation par Meta/);
  assert.equal(messages().length, avant);

  // approbation annoncée par le webhook de Meta, comme en vrai
  for (const id of ids) {
    await statut(id, 'APPROVED');
    await fetch(`${BANC}/meta/webhook`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ object: 'whatsapp_business_account', entry: [{ id: '922000000000002', changes: [{ field: 'message_template_status_update', value: { event: 'APPROVED', message_template_id: Number(id), message_template_name: 'x', message_template_language: 'fr' } }] }] }) });
  }
  const id = refus.data.relais.id;
  const relance = await alice.post(`/relais/${id}/relancer`);
  assert.equal(relance.data?.whatsapp?.[0]?.etat, 'envoye', JSON.stringify(relance));
  await bruno.post(`/relais/${id}/repondre`, { action: 'question', texte: 'QUESTION-RESERVEE ?' });
  await alice.post(`/relais/${id}/repondre`, { action: 'reponse', texte: 'REPONSE-RESERVEE' });
  const m = messages().slice(avant);
  assert.deepEqual(m.map((c) => [c.body.to, c.body.template.name]), [
    ['972500000102', 'mk_relais_recu_fr'], ['972500000101', 'mk_relais_reponse_fr'], ['972500000102', 'mk_relais_reponse_fr']]);
  for (const c of m) assert.deepEqual(c.body.template.components.slice(1).map((x: any) => x.parameters[0].text), [String(id), String(id)]);
  assert.ok(!JSON.stringify(m).match(/RESERVEE|confidentiel/));

  // texte montré dans l'aperçu = texte réellement envoyé
  const d = demande();
  const a = await alice.post('/relais/apercu', d);
  await uselee.mode('relais', 'http://uselee-bench-gw:8080/externe/wa/send');
  await alice.post('/relais/creer', { ...d, code: a.data.code });
  const [appel] = (await uselee.appels()).slice(-1);
  assert.ok(appel.reponse.data.data.includes(a.data.whatsapp), JSON.stringify(appel.reponse));
});
