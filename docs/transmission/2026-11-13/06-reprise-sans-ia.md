# Reprise sans IA

## 1. Prérequis sur une nouvelle machine

- Git ;
- Node.js 24.16 ou supérieur ;
- npm ;
- Docker uniquement si l'on veut reproduire l'image VPS ;
- Chromium Playwright pour les E2E ;
- accès GitHub au dépôt privé ;
- accès SSH au KVM4 seulement pour l'exploitation.

Ne jamais demander ni copier les secrets GeniusPay, Google, e-mail ou production dans le dépôt. Les valeurs restent dans l'environnement privé du serveur.

## 2. Reprise propre sur une nouvelle machine

```powershell
git clone https://github.com/codescooper/baara.git
Set-Location baara
node --version
npm ci
npm run check
npx playwright install chromium
npm run test:e2e
npm audit --omit=dev
```

Résultat attendu avant toute modification : installation reproductible, tests verts et audit compris. Au 13 novembre 2026, l'audit est attendu en échec à cause de Next.js 16.4.0 ; corriger ce point avant livraison.

## 3. Reprise sûre sur le PC actuel

Le checkout `C:\Users\BEJ technologie\Documents\baara` contient des modifications et fichiers non suivis. Ne pas le nettoyer brutalement.

```powershell
Set-Location 'C:\Users\BEJ technologie\Documents\baara'
git fetch origin
git status --short
git worktree add '..\baara-next-security' -b 'codex/next-security' origin/main
Set-Location '..\baara-next-security'
npm ci
```

Ce worktree part de la version distante déployée sans toucher aux PDF, vidéos, scripts ou modifications locales du dossier historique.

## 4. Corriger la dépendance critique

Dans le worktree propre :

1. consulter les avis npm et la documentation Next.js actuelle ;
2. choisir une version corrigée compatible avec Node 24 et React 19 ;
3. modifier `package.json` et le lockfile ;
4. exécuter :

```powershell
npm audit --omit=dev
npm run check
npm run test:e2e
```

5. examiner les différences et l'absence de secrets ;
6. faire relire, fusionner dans `main`, puis surveiller la CI et le KVM4.

Ne pas considérer un simple `npm audit fix` réussi comme preuve suffisante : le build, les 71 tests et les trois projets Playwright doivent passer.

## 5. Vérifier la mise à jour automatique

Après fusion dans `main` :

```powershell
gh run list --repo codescooper/baara --limit 5
Invoke-WebRequest https://barafort.awema.cloud/api/health -UseBasicParsing
ssh kvm4 "sudo cat /opt/awema-barafort/deployed.sha"
ssh kvm4 "sudo docker inspect --format '{{.Config.Image}} {{.State.Health.Status}}' awema-barafort"
```

La CI doit être verte, le SHA KVM4 doit égaler `origin/main`, le conteneur doit être `healthy` et l'API doit répondre `200`.

En cas d'échec, lire :

```bash
ssh kvm4 "sudo journalctl -u awema-barafort-deploy.service -n 200 --no-pager"
ssh kvm4 "sudo docker logs --tail 200 awema-barafort"
```

Le script refuse de retenter sans fin un commit inscrit dans `failed.sha`. Un commit correctif ultérieur déclenche un nouveau parcours.

## 6. Reprendre GeniusPay

1. rechercher les e-mails reçus après le 20 octobre 2026 ;
2. confirmer le statut du dossier `GP-2026-04038` ;
3. vérifier si le brouillon au support a été envoyé ;
4. obtenir un lien fonctionnel et la liste finale des pièces ;
5. faire approuver explicitement le dépôt des pièces personnelles ;
6. installer les secrets sandbox uniquement sur le KVM4 ;
7. déclarer le webhook `barafort.awema.cloud` ;
8. exécuter toute la matrice de recette ;
9. ne passer `BAARA_BILLING_ENFORCED=true` qu'après signature du rapport.

## 7. Reprendre la bêta terrain

1. sélectionner 3 à 5 boutiques consentantes ;
2. créer des invitations individuelles ;
3. fournir l'objectif de test, pas le chemin de clics ;
4. tester produit, QR, vente, reçu, dépense, crédit, équipe, déconnexion et second appareil ;
5. imprimer réellement les trois formats ;
6. collecter temps, hésitations, erreurs et demandes d'aide ;
7. classer chaque défaut P0/P1/P2 ;
8. rejouer la recette ciblée après correction ;
9. décider GO/NO-GO au bout de sept jours sans P0.

## 8. Fichiers à lire avant toute décision

```text
STATUS.md
MVP_FINALIZATION_ROADMAP.md
MIGRATION_BAARA_AWEMA_CLOUD.md
GENIUSPAY_SANDBOX.md
docs/testing/critical-path-strategy.md
docs/testing/human-terrain-checklist.md
docs/transmission/2026-11-13/README.md
```

## 9. Interdictions de reprise

- ne pas exécuter `git reset --hard` ou `git clean` dans le checkout actuel ;
- ne pas restaurer automatiquement la base après une migration ratée ;
- ne pas activer les paiements sans sandbox ;
- ne pas publier les pièces KYC, secrets ou invitations ;
- ne pas annoncer `baara.awema.cloud` comme opérationnel tant que le DNS ne répond pas ;
- ne pas confondre tests automatisés, validation terrain et autorisation commerciale.

