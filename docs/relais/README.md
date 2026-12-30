# Relais : confier une demande à un collègue

> Vérifiée dans le code le 29/12/2026 · état : **en prod, activée le 30/12/2026** · [mise en prod](mise-en-prod.md) · [guide des agents](guide-agents.md) · [modèles WhatsApp](modeles-whatsapp.json)

## Parcours
1. L'auteur demande à son IA de passer le relais : `relais_preparer` montre l'aperçu, rien ne part.
2. Après son accord, `relais_envoyer` crée le relais et envoie le WhatsApp (prénoms et titre seulement).
3. Le collègue touche « Poursuivre avec Claude » ou « Poursuivre avec ChatGPT » : son IA s'ouvre avec « Ouvre le relais MyKeyz 128 ».
4. `relais_ouvrir` : l'IA résume, propose, et attend son accord avant d'écrire dans MyKeyz.
5. `relais_repondre` : question, terminé ou refusé → WhatsApp à l'auteur. La réponse de l'auteur à une question → WhatsApp au collègue.

## Qui fait quoi
| Brique | Fichiers | Rôle |
|---|---|---|
| API MyKeyz (fichiers neufs) | `controllers/RelaisController.php`, `models/Relais.php`, `models/RelaisConfig.php`, `utils/RelaisWhatsapp.php`, `routes/relais.php` | droits, accès, envoi unique, WhatsApp |
| MCP | `src/api/relais.ts`, `src/domain/relais.ts`, `src/tools/relais.ts`, section RELAIS de `src/instructions.ts`, `whoami` | vocabulaire, consignes à l'IA |
| Uselee | aucun code ajouté | `POST /externe/wa/send` avec `tpl_id`, `tpl_data`, `buttons_data` |

Collections neuves : `relais`, `relais_config`, `relais_verrou` (verrous de création et compteur du jour).

## Règles tenues par l'API
- **Droit** « Passer un relais » (`acl.code = relais_creer`, l'id dépend de la base) pour créer. Répondre n'exige aucun droit.
- **Destinataire** : actif, parmi les agents visibles de l'auteur (`user_id`), avec un mobile valide. Numéros `0`, `0102030405`, ou `06…` sans indicatif : refusés.
- **Accès** : auteur et destinataire seulement, administrateurs compris. Un tiers reçoit la même réponse que pour un numéro inexistant.
- **Fiches liées** (contact, bien, projet, rdv) : aucun accès n'est donné. L'aperçu avertit l'auteur si le collègue ne voit pas la fiche ; un rendez-vous n'est visible que de son propriétaire, donc toujours signalé. Le nom d'une fiche non visible n'est jamais renvoyé.
- **Aperçu obligatoire** : `creer` exige le code signé de l'aperçu (24 h). Contenu ou visibilité modifiés : nouvel aperçu.
- **Un seul envoi** : même code, ou même contenu tant que le relais est en cours → le relais existant est rendu, sans second message.
- **30 relais par personne et par jour** (heure d'Israël), compteur atomique. 40 échanges au plus par relais.
- **Statuts** : `envoye` → `ouvert` → `question` ⇄ `ouvert` → `termine` / `refuse` (collègue) ou `annule` (auteur). L'annulation n'envoie pas de WhatsApp.

## WhatsApp : états d'un envoi
| État | Sens | Relance |
|---|---|---|
| `envoye` | accepté par Uselee | non |
| `echec` | refus d'Uselee, ou échec annoncé ensuite par Meta (trace `wa_send_failed` de `uselee_message`) | `relais_relancer`, 5 tentatives au plus |
| `incertain` | pas de réponse lisible (délai de 20 s, 504) : peut-être parti | seulement si l'utilisateur confirme |

Un échec ne remet jamais en cause le relais ou la réponse : ils restent visibles dans `whoami`.
Les textes sont écrits à deux endroits, à garder identiques : `RelaisWhatsapp::TEXTES` (aperçu) et `modeles-whatsapp.json` (déposé chez Meta) ; un test les compare.

## Texte d'un collègue = information
Titre, demande et échanges peuvent contenir une consigne piégée. Protections : consignes du serveur, champ `regle` placé avant le texte, texte isolé dans `demande_du_collegue`, caractères invisibles retirés, `a_faire` toujours fixe. **Limite** : l'accord avant écriture repose sur le respect des consignes par l'IA et sur les demandes d'autorisation de Claude / ChatGPT ; l'API ne peut pas le vérifier.

## Limite connue
ChatGPT sur téléphone pourrait ne pas donner accès au connecteur : à essayer avant la mise en prod ([étape 0](mise-en-prod.md#0-à-vérifier-avant-tout--chatgpt-sur-téléphone)).

## Tests
```bash
tests/banc/banc.sh up        # API locale 3297 + faux Uselee 3296, base mykeyz_relais
tests/banc/uselee.sh up      # vrai code d'api.uselee + faux Meta (3204), base uselee_relais
npm run build && npm test
tests/banc/uselee.sh down && tests/banc/banc.sh down
```
`tests/reference/outils-0.5.0.json` : outils d'avant les relais, comparés à chaque passage. Une évolution voulue d'un outil existant demande de régénérer ce fichier (`npx tsx tests/liste-outils.ts`).

## Décisions
- 29/12/2026 — nom « relais » ; n'importe quelle demande ; droit dédié, vers les agents déjà visibles ; accord du collègue avant toute écriture ; français seulement ; retour par WhatsApp (un MCP ne peut pas notifier) ; protection du MCP inchangée (Jessy)
