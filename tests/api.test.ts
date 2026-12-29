/** API /relais/* sur le banc local (tests/banc/banc.sh up). */
import { before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { alice, bruno, eve, franck, hugo, demande, installer, mongo, uselee, API } from './outils.js';

let droit = 0;
before(async () => { droit = await installer(); });
beforeEach(async () => { await uselee.vider(); });
const refuse = (r: any, re: RegExp) => { assert.equal(r.status, false, JSON.stringify(r)); assert.match(String(r.data), re); };
const nb = () => Number(mongo('print(db.relais.countDocuments())'));

test('installation : droit créé une seule fois, sans collision d’identifiant, visible dans l’arbre des droits', async () => {
  assert.equal(droit, 30);
  const again = await franck.post('/relais/config', { installer_droit: true });
  assert.equal(again.data.droit_id, droit);
  const arbre = await alice.get('/acl/liste');
  const m = arbre.data.find((x: any) => x.label === 'Relais');
  assert.equal(m.id, '7-Relais');
  assert.deepEqual(m.children.map((c: any) => [c.id, c.label]), [[30, 'Passer un relais']]);
  assert.equal(mongo('print(db.acl.countDocuments({id:1}), db.acl_module.countDocuments({id:1}))'), '1 1');
  assert.ok(!JSON.stringify(again).includes('secret'));
  assert.equal((await alice.post('/relais/config', { enabled: false })).http, 401);
  assert.equal((await alice.get('/relais/config')).http, 401);
});

test('sans jeton → 401', async () => {
  for (const [m, p] of [['GET', '/relais/resume'], ['POST', '/relais/creer'], ['POST', '/relais/1/ouvrir']])
    assert.equal((await fetch(API + p, { method: m })).status, 401);
});

test('création : sans droit, agent non visible, inactif, inexistant, soi-même, sans numéro → refus, rien créé ni envoyé', async () => {
  const avant = nb();
  refuse(await eve.passer(demande()), /droit « Passer un relais »/);
  refuse(await eve.get('/relais/destinataires'), /droit/);
  refuse(await alice.passer(demande({ destinataire_id: 9008 })), /pas parmi les agents que vous voyez/);
  refuse(await alice.passer(demande({ destinataire_id: 424242 })), /pas parmi les agents que vous voyez/);
  refuse(await alice.passer(demande({ destinataire_id: 9003 })), /inactif/);
  refuse(await alice.passer(demande({ destinataire_id: 9001 })), /soi-même/);
  refuse(await alice.passer(demande({ destinataire_id: 9004 })), /Denis n'a pas de numéro de mobile valide/);
  // création directe, sans aperçu ou avec un code inventé
  refuse(await alice.post('/relais/creer', demande()), /aperçu/);
  refuse(await alice.post('/relais/creer', { ...demande(), code: `${Math.floor(Date.now() / 1000)}-0123456789abcdef-0123456789abcdef01234567` }), /aperçu/);
  refuse(await alice.passer(demande({ titre: 'x'.repeat(81) })), /Titre trop long/);
  refuse(await alice.passer(demande({ titre: ' ​ ' })), /obligatoires/);
  refuse(await alice.passer(demande({ echeance: '2020-01-01' })), /passée/);
  refuse(await alice.passer(demande({ echeance: '2027-02-31' })), /invalide/);
  assert.equal(nb(), avant);
  assert.equal((await uselee.appels()).length, 0);
  const d = await alice.get('/relais/destinataires');
  assert.deepEqual(d.data.map((x: any) => [x.id, x.joignable]).sort(), [[9002, true], [9004, false], [9005, true], [9006, true], [9007, true], [9009, false]]);
  assert.ok(!JSON.stringify(d.data).includes('97250'), 'aucun numéro renvoyé');
});

test('aperçu puis envoi : contenu quelconque, un WhatsApp avec prénoms et titre seulement, deux boutons', async () => {
  const d = demande({ titre: 'Récupérer\nles clés   du bureau', demande: 'Passe chez Lévy à 17 h.\nCode porte SECRET-4455', echeance: '2027-03-01' });
  const a = await alice.post('/relais/apercu', d);
  assert.equal(a.status, true, JSON.stringify(a));
  assert.equal((await uselee.appels()).length, 0, 'aperçu : rien envoyé');
  const r = await alice.post('/relais/creer', { ...d, code: a.data.code });
  assert.equal(r.data.relais.statut, 'envoye');
  assert.equal(r.data.relais.whatsapp[0].etat, 'envoye');
  const [w] = await uselee.appels();
  assert.equal(w.auth, 'jeton-local-relais');
  assert.deepEqual(w.body, {
    phone: '972500000102', tpl_id: '922100000000101',
    tpl_data: { prenom_destinataire: 'Bruno', prenom_auteur: 'Alice', titre: 'Récupérer les clés du bureau' },
    buttons_data: [String(r.data.relais.id), String(r.data.relais.id)],
  });
  assert.ok(!JSON.stringify(w.body).match(/SECRET|Lévy|Auteur|Dest\b/));
  assert.match(a.data.whatsapp, /^Bonjour Bruno, Alice vous passe un relais/);
});

test('contenu modifié après l’aperçu → refus', async () => {
  const d = demande();
  const a = await alice.post('/relais/apercu', d);
  refuse(await alice.post('/relais/creer', { ...d, demande: 'autre chose', code: a.data.code }), /ne correspond pas à l'aperçu/);
  refuse(await alice.post('/relais/creer', { ...d, destinataire_id: 9007, code: a.data.code }), /ne correspond pas/);
  refuse(await franck.post('/relais/creer', { ...d, code: a.data.code }), /ne correspond pas/);
  assert.equal((await uselee.appels()).length, 0);
});

test('un relais = un seul envoi : rappel, nouvel aperçu identique, 8 appels simultanés', async () => {
  const d = demande();
  const code = (await alice.post('/relais/apercu', d)).data.code;
  const code2 = (await alice.post('/relais/apercu', d)).data.code;
  const rs = await Promise.all(Array.from({ length: 8 }, (_, i) => alice.post('/relais/creer', { ...d, code: i % 2 ? code : code2 })));
  assert.equal(new Set(rs.map((r) => r.data.relais.id)).size, 1, JSON.stringify(rs.map((r) => r.data)));
  assert.equal(rs.filter((r) => r.data.deja_envoye === false).length, 1);
  const encore = await alice.post('/relais/creer', { ...d, code });
  assert.equal(encore.data.deja_envoye, true);
  const a = await alice.post('/relais/apercu', d);
  assert.match(a.data.avertissements.join(), /identique est déjà en cours/);
  assert.equal((await alice.post('/relais/creer', { ...d, code: a.data.code })).data.deja_envoye, true);
  assert.equal((await uselee.appels()).length, 1);
});

test('numéros uniques en créations simultanées', async () => {
  const rs = await Promise.all(Array.from({ length: 6 }, () => alice.passer(demande())));
  assert.equal(new Set(rs.map((r) => r.data.relais.id)).size, 6);
});

test('30 relais par jour au plus, même en rafale', async () => {
  mongo('db.relais_verrou.deleteMany({_id:/^quota:9009/})');
  const rs = await Promise.all(Array.from({ length: 34 }, () => hugo.passer(demande())));
  assert.equal(rs.filter((r) => r.status).length, 30);
  for (const r of rs.filter((x) => !x.status)) assert.match(r.data, /Limite atteinte : 30/);
  assert.equal((await uselee.appels()).length, 30);
  assert.equal(mongo('print(db.relais.countDocuments({auteur_id:9009}))'), '30');
});

test('accès : tiers et administrateur exclus, réponse identique à un numéro inexistant', async () => {
  const id = (await alice.passer(demande())).data.relais.id;
  for (const qui of [eve, franck, hugo]) {
    for (const [route, corps] of [['ouvrir', {}], ['repondre', { action: 'termine', texte: 'x' }], ['annuler', {}], ['relancer', {}]] as const) {
      const vrai = await qui.post(`/relais/${id}/${route}`, corps);
      const faux = await qui.post(`/relais/99999999/${route}`, corps);
      assert.deepEqual(vrai, faux);
      refuse(vrai, /^Relais introuvable !$/);
    }
    assert.ok(!JSON.stringify(await qui.post('/relais/liste', { sens: 'tous', limit: 100 })).includes(`"id":${id},"titre"`));
    assert.ok(!JSON.stringify((await qui.get('/relais/resume')).data).includes(`"id":${id},"titre"`));
  }
  assert.equal((await bruno.post(`/relais/${id}/ouvrir`)).data.statut, 'ouvert');
  assert.equal((await alice.post(`/relais/${id}/ouvrir`)).data.mon_role, 'auteur');
});

test('fiches liées : auteur averti avant l’envoi, aucun droit élargi, aucun nom révélé', async () => {
  const fiches = [{ type: 'contact', id: 990001 }, { type: 'rdv', id: 990001 }, { type: 'bien', id: 2 }];
  const d = demande({ fiches });
  const a = await alice.post('/relais/apercu', d);
  assert.equal(a.data.avertissements.length, 2, JSON.stringify(a.data));
  assert.match(a.data.avertissements[0], /Bruno ne voit pas la fiche contact 990001 \(Client Prive-Alice\)/);
  assert.match(a.data.avertissements[1], /rdv 990001/);
  const id = (await alice.post('/relais/creer', { ...d, code: a.data.code })).data.relais.id;
  const vu = await bruno.post(`/relais/${id}/ouvrir`);
  const f = Object.fromEntries(vu.data.fiches.map((x: any) => [x.type, x]));
  assert.equal(f.contact.accessible, false); assert.equal(f.contact.libelle, null);
  assert.equal(f.rdv.accessible, false); assert.equal(f.bien.accessible, true);
  assert.match(f.bien.libelle, /MKL-2/);
  assert.ok(!JSON.stringify(vu).match(/Prive-Alice|notaire \d* 2027/));
  refuse(await bruno.get('/contact/990001'), /introuvable/);
  assert.equal(mongo('print(JSON.stringify(db.user.findOne({id:9002}).user_id))'), '[9002]');
  // une fiche que l'auteur ne voit pas lui-même ne révèle rien
  refuse(await alice.passer(demande({ fiches: [{ type: 'contact', id: 990003 }] })), /^Fiche liée introuvable : contact 990003\.$/);
  // visibilité retirée entre l'aperçu et l'envoi : nouvel aperçu exigé
  const d2 = demande({ destinataire_id: 9002, fiches: [{ type: 'contact', id: 990002 }] });
  const a2 = await alice.post('/relais/apercu', d2);
  assert.deepEqual(a2.data.avertissements, []);
  mongo('db.contact.updateOne({id:990002},{$set:{user_id:9001}})');
  refuse(await alice.post('/relais/creer', { ...d2, code: a2.data.code }), /refaites un aperçu/);
  mongo('db.contact.updateOne({id:990002},{$set:{user_id:9002}})');
});

test('question → réponse → fin : statuts, non lus, WhatsApp dans les deux sens, rappels sans second envoi', async () => {
  const id = (await alice.passer(demande({ demande: 'texte réservé' }))).data.relais.id;
  await uselee.vider();
  await bruno.post(`/relais/${id}/ouvrir`);
  refuse(await alice.post(`/relais/${id}/repondre`, { action: 'reponse', texte: 'x' }), /Aucune question/);
  refuse(await alice.post(`/relais/${id}/repondre`, { action: 'termine', texte: 'x' }), /Seul le destinataire/);
  refuse(await bruno.post(`/relais/${id}/repondre`, { action: 'reponse', texte: 'x' }), /Seul l'auteur/);
  refuse(await bruno.post(`/relais/${id}/repondre`, { action: 'termine', texte: ' ' }), /compte rendu/);
  refuse(await bruno.post(`/relais/${id}/repondre`, { action: 'refuse' }), /raison/);
  const q = { action: 'question', texte: 'Quel numéro confidentiel ?' };
  const qs = await Promise.all([1, 2, 3, 4].map(() => bruno.post(`/relais/${id}/repondre`, q)));
  assert.equal(qs.filter((r) => r.data.deja_fait === false).length, 1);
  assert.equal(qs[0].data.relais.statut, 'question');
  let neuf = (await alice.get('/relais/resume')).data;
  assert.ok(neuf.non_lus.relais.some((r: any) => r.id === id)); assert.ok(neuf.questions_sans_reponse.relais.some((r: any) => r.id === id));
  const vu = await alice.post(`/relais/${id}/ouvrir`);
  assert.equal(vu.data.echanges.length, 1);
  assert.equal((await alice.get('/relais/resume')).data.non_lus.relais.some((r: any) => r.id === id), false);
  assert.equal((await alice.post(`/relais/${id}/repondre`, { action: 'reponse', texte: 'Le 05…' })).data.relais.statut, 'ouvert');
  neuf = (await bruno.get('/relais/resume')).data;
  assert.ok(neuf.a_traiter.relais.some((r: any) => r.id === id)); assert.ok(neuf.non_lus.relais.some((r: any) => r.id === id));
  const fin = { action: 'termine', texte: 'Fait, il signe jeudi.' };
  assert.equal((await bruno.post(`/relais/${id}/repondre`, fin)).data.relais.statut, 'termine');
  assert.equal((await bruno.post(`/relais/${id}/repondre`, fin)).data.deja_fait, true);
  refuse(await bruno.post(`/relais/${id}/repondre`, { action: 'refuse', texte: 'non' }), /déjà terminé/);
  refuse(await alice.post(`/relais/${id}/annuler`), /déjà terminé/);
  const w = await uselee.appels();
  assert.deepEqual(w.map((x) => [x.body.phone, x.body.tpl_id, x.body.tpl_data.prenom_auteur, x.body.buttons_data.join()]), [
    ['972500000101', '922100000000102', 'Bruno', `${id},${id}`],
    ['972500000102', '922100000000102', 'Alice', `${id},${id}`],
    ['972500000101', '922100000000102', 'Bruno', `${id},${id}`],
  ]);
  assert.ok(!JSON.stringify(w).match(/confidentiel|jeudi|05…|réservé/));
});

test('refus : WhatsApp à l’auteur ; annulation : auteur seulement, sans WhatsApp, vue par le destinataire', async () => {
  const a = (await alice.passer(demande())).data.relais.id;
  const b = (await alice.passer(demande())).data.relais.id;
  await uselee.vider();
  assert.equal((await bruno.post(`/relais/${a}/repondre`, { action: 'refuse', texte: 'Je suis absent.' })).data.relais.statut, 'refuse');
  assert.equal((await uselee.appels())[0].body.phone, '972500000101');
  refuse(await bruno.post(`/relais/${b}/annuler`), /Seul l'auteur/);
  assert.equal((await alice.post(`/relais/${b}/annuler`, { raison: 'réglé' })).data.relais.statut, 'annule');
  assert.equal((await alice.post(`/relais/${b}/annuler`, { raison: 'réglé' })).data.deja_fait, true);
  assert.equal((await uselee.appels()).length, 1);
  const neuf = (await bruno.get('/relais/resume')).data;
  assert.ok(neuf.non_lus.relais.some((r: any) => r.id === b)); assert.ok(!neuf.a_traiter.relais.some((r: any) => r.id === b));
});

test('échec WhatsApp : relais gardé, signalé, relançable une fois à la fois', async () => {
  await uselee.mode('refus');
  const r = await alice.passer(demande());
  const id = r.data.relais.id;
  assert.equal(r.data.relais.whatsapp[0].etat, 'echec');
  assert.match(r.data.relais.whatsapp[0].erreur, /attente de validation/);
  assert.ok((await alice.get('/relais/resume')).data.whatsapp_en_echec.relais.some((x: any) => x.id === id));
  refuse(await bruno.post(`/relais/${id}/relancer`), /Aucun WhatsApp en échec/);
  await uselee.vider();
  const rs = await Promise.all([1, 2, 3, 4].map(() => alice.post(`/relais/${id}/relancer`)));
  assert.equal(rs.filter((x) => x.status).length, 1);
  assert.equal((await uselee.appels()).length, 1);
  refuse(await alice.post(`/relais/${id}/relancer`), /Aucun WhatsApp en échec/);
  assert.equal((await alice.get('/relais/resume')).data.whatsapp_en_echec.relais.some((x: any) => x.id === id), false);
});

test('réponse illisible (504) : « incertain », jamais renvoyé sans confirmation', async () => {
  await uselee.mode('illisible');
  const id = (await alice.passer(demande())).data.relais.id;
  await uselee.vider();
  refuse(await alice.post(`/relais/${id}/relancer`), /peut-être déjà parti/);
  assert.equal((await uselee.appels()).length, 0);
  assert.equal((await alice.post(`/relais/${id}/relancer`, { forcer: true })).data.whatsapp[0].etat, 'envoye');
});

test('Uselee muet (délai dépassé) : « incertain », le relais existe et l’appel rend la main', async () => {
  await uselee.mode('muet');
  const r = await alice.passer(demande());
  assert.equal(r.data.relais.whatsapp[0].etat, 'incertain');
  assert.match(r.data.relais.whatsapp[0].erreur, /pas répondu à temps/);
});

test('échec annoncé après coup par Meta (webhook existant de MyKeyz) → relançable', async () => {
  const id = (await alice.passer(demande())).data.relais.id;
  const [w] = await uselee.appels();
  await fetch(`${API}/wa/webhook/uselee`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ event: 'wa_send_failed', 'api-key': 'jeton-local-relais', data: { id: w.id, contact_id: 1, type: 'template', data: 'x', meta: null } }) });
  const l = await alice.post('/relais/liste', { sens: 'envoyes', limit: 100 });
  const vu = l.data.find((x: any) => x.id === id);
  assert.equal(vu.whatsapp[0].etat, 'echec');
  assert.equal(vu.whatsapp[0].relancable, true);
});

test('auteur sans numéro : averti avant l’envoi, réponse gardée malgré l’échec WhatsApp', async () => {
  mongo('db.relais_verrou.deleteMany({_id:/^quota:9009/})');
  const d = demande();
  const a = await hugo.post('/relais/apercu', d);
  assert.match(a.data.avertissements.join(), /Vous n'avez pas de numéro/);
  const id = (await hugo.post('/relais/creer', { ...d, code: a.data.code })).data.relais.id;
  const r = await bruno.post(`/relais/${id}/repondre`, { action: 'termine', texte: 'ok' });
  assert.equal(r.data.relais.statut, 'termine');
  assert.equal(r.data.relais.whatsapp[0].etat, 'echec');
  assert.ok((await hugo.get('/relais/resume')).data.non_lus.relais.some((x: any) => x.id === id));
});

test('liste : sens, statut, pagination, sans le texte des demandes', async () => {
  const id = (await alice.passer(demande({ demande: 'MARQUEUR-LISTE' }))).data.relais.id;
  const l = await alice.post('/relais/liste', { sens: 'envoyes', statut: ['envoye'], limit: 2 });
  assert.equal(l.data.length, 2); assert.equal(l.data[0].id, id); assert.ok(l.totalRow > 2);
  assert.ok(!JSON.stringify(l).includes('MARQUEUR'));
  assert.ok((await alice.post('/relais/liste', { sens: 'envoyes', statut: ['termine'] })).data.every((x: any) => x.statut === 'termine'));
  assert.equal((await alice.post('/relais/liste', { sens: 'recus' })).totalRow, 0);
  assert.deepEqual((await alice.post('/relais/liste', { statut: { $ne: 'x' } })).data, []);
});

test('relais désactivés : plus de création, la lecture reste possible', async () => {
  await franck.post('/relais/config', { enabled: false });
  refuse(await alice.passer(demande()), /pas encore activés/);
  assert.equal((await bruno.get('/relais/resume')).status, true);
  await franck.post('/relais/config', { enabled: true });
});
