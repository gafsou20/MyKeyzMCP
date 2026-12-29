// Faux Uselee : garde les envois reçus, répond selon le mode choisi par les tests.
//   POST /externe/wa/send        comme api.uselee.com
//   GET|DELETE /__appels         envois reçus / remise à zéro
//   POST /__mode {mode, vers?}   ok | refus | illisible | muet | relais (transmet au vrai code d'Uselee : banc api.uselee.com)
import http from 'node:http';
let appels = []; let mode = 'ok'; let vers = null; let n = 5000;
const corps = (req) => new Promise((r) => { let b = ''; req.on('data', (d) => { b += d; }); req.on('end', () => r(b)); });
http.createServer(async (req, res) => {
  const b = await corps(req);
  const json = (o, code = 200) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
  if (req.url === '/__appels') { if (req.method === 'DELETE') { appels = []; mode = 'ok'; } return json(appels); }
  if (req.url === '/__mode') { ({ mode, vers = null } = JSON.parse(b)); return json({ mode }); }
  if (req.url !== '/externe/wa/send') return json({ status: false, data: 'route' }, 404);
  const appel = { auth: req.headers.authorization, body: JSON.parse(b), id: ++n }; appels.push(appel);
  if (mode === 'refus') return json({ status: false, data: 'Modèle en attente de validation par Meta' });
  if (mode === 'illisible') { res.writeHead(504, { 'Content-Type': 'text/html' }); return res.end('<html>504 Gateway Time-out</html>'); }
  if (mode === 'muet') return; // aucune réponse : délai dépassé côté PHP
  if (mode === 'relais') {
    const r = await fetch(vers, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: req.headers.authorization }, body: b });
    const t = await r.text(); try { appel.reponse = JSON.parse(t); } catch { appel.reponse = t; }
    res.writeHead(r.status, { 'Content-Type': 'application/json' }); return res.end(t);
  }
  await new Promise((r) => setTimeout(r, 150)); // laisse aux appels simultanés le temps de se croiser
  json({ status: true, data: { id: appel.id, contact_id: 1, type: 'template' } });
}).listen(8080);
