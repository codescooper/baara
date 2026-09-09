# BARAFOR — installation locale sous Windows

## Prérequis

- Windows 10 ou 11
- Node.js 22.13 ou une version plus récente
- Git

## Installation

```powershell
git clone https://github.com/codescooper/baara.git
cd baara
npm install
npm run dev
```

Ouvrez ensuite l’adresse affichée dans le terminal, généralement
`http://localhost:5173`.

## Validation avant publication

```powershell
npm run check
```

Cette commande vérifie successivement ESLint, TypeScript, les tests métier et le
build de production. Une publication ne doit pas être lancée si une étape échoue.

## Services locaux

L’interface peut démarrer localement, mais l’authentification ChatGPT et la base
Cloudflare D1 dépendent de l’environnement d’hébergement. Les données privées ne
sont jamais mises en cache par le service worker.

## Fichiers principaux

- `app/page.tsx` : orchestration de l’application
- `app/components/` : écrans et composants
- `app/hooks/` : état, panier et synchronisation
- `app/lib/` : règles métier et sauvegardes
- `app/api/` : synchronisation, journal et retours pilote
- `db/` et `drizzle/` : schéma et migrations D1
