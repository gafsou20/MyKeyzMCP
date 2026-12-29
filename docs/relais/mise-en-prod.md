# Relais : mise en production

> **État le 29/12/2026 au soir** (ordre de Jessy) : étape 1 **faite** (API) ; étape 4 **soumise** à Meta, en attente : `mk_relais_recu_fr` = `1861301535077244`, `mk_relais_reponse_fr` = `2186467705292810` (utilitaires) ; étape 5 : **fichiers placés**, install, build et redémarrage par Jessy. étape 2 **faite** par bloc temporaire de `TestController` (retiré) : module « Relais » et droit « Passer un relais », attribué à personne ; `relais_config` créé avec les deux modèles, **`enabled: false`**. Restent les étapes 0, 3, 6 (passer `enabled` à `true` une fois les modèles approuvés), 7, 8.
> Étape 5, retour arrière : `/root/.backups/mcp-mykeyz-20261229/avant.tar.gz` sur le serveur (pas de dépôt git là-bas : ni `git pull`, ni `git checkout`).
> Chaque étape restante attend l'ordre de Jessy. Tant que l'étape 6 n'est pas faite, aucun relais ne peut être créé.
> Aucune variable du MCP à changer. Aucun code à envoyer sur api.uselee.com.

## 0. À vérifier avant tout : ChatGPT sur téléphone
L'aide d'OpenAI (lue le 29/12/2026) réserve l'ajout d'un serveur MCP personnalisé au **web**, pour les offres Business, Enterprise et Edu, et répond « No - web only » pour le mobile. Elle ne dit pas clairement si un connecteur déjà ajouté est utilisable dans l'application. L'aide de Claude confirme l'usage sur téléphone.
**Essai d'une minute** : sur le téléphone d'une personne déjà reliée, demander à ChatGPT « Qui suis-je dans MyKeyz ? ». Si cela échoue, le bouton « Poursuivre avec ChatGPT » ouvrira bien l'application, mais sans accès au relais : décider s'il faut le garder **avant** de déposer les modèles chez Meta (étape 4).

## 1. Fichiers de l'API
```bash
cd /root/api.mykeyz.jg.app && git pull
curl -s -o /dev/null -w '%{http_code}\n' https://api.mykeyz.jg.app/relais/resume     # avant : 404
./deploy.sh models/Relais.php models/RelaisConfig.php utils/RelaisWhatsapp.php controllers/RelaisController.php routes/relais.php
curl -s -o /dev/null -w '%{http_code}\n' https://api.mykeyz.jg.app/relais/resume     # après : 401
curl -s -o /dev/null -w '%{http_code}\n' https://api.mykeyz.jg.app/uselee/widget     # l'existant répond toujours : 401
```

## 2. Droit « Passer un relais »
À lancer par un administrateur (Jessy, Zach ou Elia) dans un terminal ; le mot de passe n'est ni affiché ni gardé.
```bash
A=https://api.mykeyz.jg.app
read -rp 'E-mail MyKeyz : ' E; read -rsp 'Mot de passe : ' P; echo
T=$(E="$E" P="$P" python3 -c 'import json,os;print(json.dumps({"email":os.environ["E"],"password":os.environ["P"],"plateform":"MCP"}))' \
  | curl -s $A/authorization/create -H 'Content-Type: application/json' -d @- | python3 -c 'import sys,json;print(json.load(sys.stdin)["data"]["token"])'); unset P
curl -s $A/relais/config -H "Authorization: $T" -H 'Content-Type: application/json' -d '{"installer_droit":true}'
```
Attendu : `droit_id` rempli, `pret` à `false`. Garder ce terminal ouvert pour l'étape 6.

## 3. Personnes, dans le CRM (Utilisateurs)
- Cocher **Relais › Passer un relais** pour les personnes choisies. Personne ne l'a par défaut.
- Compléter les **numéros de mobile** (`+972 5X…` ou `+33 6…`). Dans la copie locale de la base, qui peut dater, 7 comptes actifs sur 13 n'ont pas de numéro utilisable : Jessy, Zach, Elia, David (6), Teo, David (15), Yossef.
- Vérifier les **agents visibles** : on ne passe un relais qu'à un agent que l'on voit. Dans la copie locale, 8 agents actifs ne voient aucun collègue actif. Ajouter un agent visible ouvre aussi l'accès à ses contacts.

## 4. Modèles WhatsApp (Meta)
Contenu exact : [modeles-whatsapp.json](modeles-whatsapp.json). Le texte ne doit pas être retouché : l'aperçu montré à l'auteur le reprend.
Soit dans app.uselee.com (société MyKeyz, numéro +972 54-482-4903, éditeur de modèles), soit par l'API avec un jeton de session de cette société :
```bash
cd /root/MyKeyzMCP/docs/relais
read -rsp 'Jeton de session Uselee : ' U; echo
export PHONE_ID=$(curl -s https://api.uselee.com/meta/list -H "Authorization: $U" | grep -oE '"phone_id":"?[0-9]+' | head -1 | grep -oE '[0-9]+$'); echo "$PHONE_ID"
for m in relais_recu relais_reponse; do
  M=$m python3 -c 'import json,os;print(json.dumps({"phone_id":os.environ["PHONE_ID"],"tpl":json.load(open("modeles-whatsapp.json"))[os.environ["M"]]}))' \
    | curl -s https://api.uselee.com/meta/tpl -H "Authorization: $U" -H 'Content-Type: application/json' -d @- \
    | python3 -c 'import sys,json;d=json.load(sys.stdin);print(d["data"]["tpl"]["name"],d["data"]["tpl"]["id"]) if d["status"] else print(d)'
done
```
Vérifier que `PHONE_ID` est bien celui du numéro MyKeyz. Noter les deux identifiants, puis attendre l'état **approuvé**. Si Meta reclasse un modèle en « marketing », en parler avant de continuer : le coût et les plafonds changent.

## 5. Serveur MCP (Plesk, version 0.6.0)
```bash
git rev-parse --short HEAD      # à noter : version de retour arrière
git pull && npm install --include=dev && npm run build
```
Redémarrer l'application Node dans Plesk, puis vérifier :
```bash
curl -s https://mcp.mykeyz.jg.app/health      # "version":"0.6.0"
```
Ce build met aussi en ligne le commit `9b63fb1` (version affichée dans `/health`), en attente depuis novembre. Ne pas supprimer le fichier `.depot-secret` du serveur.

## 6. Activation
Dans le terminal de l'étape 2, avec les identifiants de l'étape 4 entre guillemets :
```bash
curl -s $A/relais/config -H "Authorization: $T" -H 'Content-Type: application/json' -d '{"tpl_recu":"ID_RECU","tpl_reponse":"ID_REPONSE","enabled":true}'
```
Attendu : `pret` à `true`.

## 7. Connecteurs
Chaque personne actualise ou reconnecte MyKeyz dans Claude ou ChatGPT, sinon les nouveaux outils n'apparaissent pas. Envoyer le [guide des agents](guide-agents.md).

## 8. Recette (vrais WhatsApp, entre deux volontaires)
1. Passer un relais, vérifier l'aperçu, puis le message reçu.
2. Toucher chaque bouton, sur iPhone et Android : l'application s'ouvre avec le bon numéro.
3. Poser une question, répondre, terminer : trois WhatsApp, dans le bon sens.
4. Avec un troisième compte, ouvrir le même numéro : « Relais introuvable ».

## Retour arrière
| Pour | Faire |
|---|---|
| Arrêter tout de suite les nouveaux relais | étape 6 avec `{"enabled":false}` ; les relais existants restent lisibles, sans WhatsApp |
| Retirer les outils | sur Plesk : `git checkout <version notée à l'étape 5>`, build, redémarrage, puis actualiser les connecteurs |
| Retirer les routes | supprimer `routes/relais.php` du serveur (`deploy.sh` ne supprime rien) : les autres fichiers deviennent inactifs |

`whoami` fonctionne même si les routes n'existent pas. Les collections `relais*` et le droit peuvent rester : rien d'autre ne les lit, à part l'arbre des droits du CRM.
