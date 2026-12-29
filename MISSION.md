# Mission — MyKeyz : « Relais », confier une demande à un collègue par son IA

> Projets : `/root/MyKeyzMCP` (`main`, fichier de mission ici) et `/root/api.mykeyz.jg.app` (`main`) · Créée le 29/12/2026 · Modèle : claude-opus-5-6 · Effort : moyen · Niveau : complet (droits, envoi de messages)
> Lire d'abord : `PROJECT.md` des deux dépôts ; `controllers/{Uselee,Campagne,Mcp}Controller.php` ; `/root/api.uselee.com/PROJECT.md` § 8 et 9 (lecture seule : **rien à coder dans api.uselee**).

## Objectif
Depuis son IA (Claude ou ChatGPT) reliée à MyKeyz, une personne autorisée passe un relais à un collègue. Il le reçoit sur WhatsApp, l'ouvre dans son IA d'un bouton, le traite, et l'auteur est prévenu par WhatsApp.
Un relais porte sur **n'importe quelle demande** (client, bien, projet, rendez-vous, démarche hors CRM), pas seulement une fiche MyKeyz.

## Constats (code lu par Alfred, 29/12/2026)
- `api.uselee.com` : `POST /externe/wa/send` accepte `tpl_id`, `tpl_data` et `buttons_data` (suffixe d'URL par bouton). Jeton et numéro : `UseleeConfig` côté MyKeyz, comme `CampagneController::sendWhatsapp`.
- Liens testés par Jessy depuis WhatsApp : `https://claude.ai/new?q=…` et `https://chatgpt.com/?q=…` ouvrent l'application avec le texte. Lien direct, sans page intermédiaire (une redirection pourrait ne pas ouvrir l'application).
- Droits : collections `acl_module` et `acl`, `user.acl` = liste d'ids, `BaseController::acl($id)`. L'arbre des droits du CRM lit ces collections : un nouveau droit y apparaît sans code.
- Copie locale de la base (peut dater) : 13 utilisateurs actifs, 9 avec un numéro de téléphone plausible, 2 déjà connectés au MCP.
- MCP en ligne : `/health` répond `oauth:false` et sans version → dernier commit non déployé et `OAUTH_JWT_SECRET` absent (les jetons sont chiffrés avec la clé de repli écrite dans le code).

## Critères de fin
**API (`api.mykeyz.jg.app`), fichiers neufs seulement**
- [ ] `Relais` : titre, demande, auteur, destinataire, échéance facultative, fiches liées facultatives (contact, bien, projet, rendez-vous), statut (envoyé, ouvert, question, terminé, refusé, annulé), échanges datés, état des envois — vérification : tests sur l'API locale
- [ ] Droit « Passer un relais » exigé pour créer ; destinataire actif et parmi les agents visibles (`user_id`) — vérification : tests (sans droit, agent non visible, agent inactif → refus)
- [ ] Lecture et réponse réservées à l'auteur et au destinataire ; un numéro deviné ne révèle rien — vérification : test avec un tiers, rôle 1 compris
- [ ] Fiche liée que le destinataire ne voit pas : l'auteur en est averti **avant** l'envoi ; aucun droit n'est élargi — vérification : test
- [ ] Destinataire sans numéro valide : refus clair avant création — vérification : test
- [ ] Un relais = un seul envoi, même si l'outil est rappelé ; échec WhatsApp gardé, signalé à l'auteur, relançable ; 30 relais par personne et par jour au plus — vérification : tests avec faux Uselee
- [ ] Question, refus, fin : WhatsApp à l'auteur, avec les deux boutons ; réponse de l'auteur à une question : WhatsApp au destinataire — vérification : tests avec faux Uselee
**MCP**
- [ ] Outils : créer, lister (reçus, envoyés, par statut), ouvrir, répondre (question, terminé avec compte rendu, refus avec raison), annuler — vérification : client MCP de bout en bout sur l'API locale
- [ ] Avant l'envoi, l'IA montre destinataire et texte et attend l'accord. À l'ouverture, elle résume, propose, et attend l'accord du destinataire **avant toute écriture** dans MyKeyz — vérification : instructions, descriptions d'outils, annotations MCP ; scénarios
- [ ] Le texte du relais est présenté comme la demande d'un collègue, jamais comme une consigne au système — vérification : test avec un texte piégé
- [ ] « Quoi de neuf » : `whoami` indique les relais reçus à traiter et les réponses non lues — vérification : test
- [ ] Les outils existants gardent leurs noms et leurs schémas — vérification : comparaison de la liste avant / après
**WhatsApp**
- [ ] Deux modèles « utilitaires » prêts : relais reçu, nouvelle réponse ; boutons « Poursuivre avec Claude » et « Poursuivre avec ChatGPT », texte prérempli finissant par le numéro du relais — vérification : `MetaTpl::validate` et `buildSend` sur le banc local
- [ ] Le WhatsApp ne contient que prénoms et titre du relais, jamais la demande complète — vérification : test
**Ensemble**
- [ ] `php -l` 7.2, `npm run typecheck`, `npm run build` ; première suite de tests automatisée du MCP pour les relais
- [ ] Paquet de mise en prod écrit, dans l'ordre, avec retour arrière : droit à ajouter, fichiers API, modèles Meta, build du MCP, actualisation du connecteur ; aucune variable du MCP à changer
- [ ] Guide d'une page pour les agents (relier MyKeyz à Claude ou ChatGPT, passer et traiter un relais) ; documentation à jour, contrôle `doc-projet`, git propre et poussé dans les deux dépôts

## Périmètre
- Autorisé : `MyKeyzMCP` ; fichiers **neufs** dans `api.mykeyz.jg.app` ; base locale `mykeyz-v2` recopiée sous un autre nom pour les essais ; banc local d'api.uselee
- Hors périmètre : authentification et clés du MCP, code d'api.uselee, écran « Relais » dans le CRM, relances automatiques, pièces jointes, relais à plusieurs personnes ou à un client
- Interdits par défaut : prod, deploy.sh, FTP, force-push, bases de prod, paiements, messages réels, soumission à Meta, suppression irréversible ; ne pas modifier l'existant de l'API MyKeyz
- Exceptions accordées par Jessy : aucune

## Décisions
- Nom → **relais**, « passer le relais » (Jessy, 29/12/2026)
- Contenu → n'importe quelle demande, pas seulement une fiche client (Jessy, 29/12/2026)
- Droit → « Passer un relais », vers les agents que la personne voit déjà (Jessy, 29/12/2026)
- Modifications → l'IA du destinataire demande toujours son accord avant de toucher à MyKeyz (Jessy, 29/12/2026)
- Langue → français uniquement (Jessy, 29/12/2026)
- Protection du MCP → laissée telle quelle : ne toucher ni à l'authentification, ni aux clés, ni aux variables (Jessy, 29/12/2026)
- Retour → par WhatsApp : un MCP ne peut pas déclencher de notification dans Claude ou ChatGPT (Jessy, 29/12/2026)

## Directives par défaut
- Destinataire ambigu (deux prénoms identiques) : l'IA demande, ne devine jamais
- L'IA ne marque un relais terminé que si le destinataire le dit ou valide
- Démarche hors MyKeyz (appel, rendez-vous physique) : l'IA aide à préparer, le destinataire confirme la fin
- Cas non prévu : option la plus prudente et réversible, notée dans « Décisions prises en autonomie »

## Étapes
1. Modèle, droits et routes de l'API — livrable : tests API
2. Envoi WhatsApp et modèles — livrable : tests avec faux Uselee, modèles validés sur le banc
3. Outils MCP et consignes — livrable : scénarios de bout en bout, texte piégé compris
4. Paquet de mise en prod, guide des agents, documentation ; repasser tous les critères

## Questions ouvertes
- Aucune

## Journal
<!-- Rempli par la mission : une entrée datée par étape (fait, preuve, prochaine étape) -->
