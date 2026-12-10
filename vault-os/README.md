# VAULT-OS 95

Klickbarer Prototyp eines Retro-Ermittlungs-Betriebssystems für einen
Minecraft-Server. Gebaut wird nur das Visuelle: alle Fenster, zwei 3D-Szenen,
drei Themes und Sounds, ausschließlich mit erfundenen Mock-Daten. Der Bauplan
steht in [`PLAN.md`](./PLAN.md), der Stand in [`docs/BUILD-LOG.md`](./docs/BUILD-LOG.md).

## Start

```bash
cd web
npm install
npm run dev          # http://localhost:3000
```

| Skript | Zweck |
| --- | --- |
| `npm run dev` | Entwicklungsserver |
| `npm run build` | statischer Export nach `web/out/` |
| `npm run typecheck` / `npm run lint` | Prüfungen |
| `npm test` | Vitest (nur Choreografie und Config-Prüfung) |
| `npm run shoot -- --route / --name start` | Screenshots in allen drei Themes nach `docs/screenshots/`, mit Konsolen- und Netzprüfung |

Im CraftControl-Panel öffnet der Knopf „VAULT-OS Vorschau" den Prototyp unter
`/vault/`. Das Panel-Image baut ihn dafür mit `VAULT_BASE_PATH=/vault`.

## Struktur

```
vault-os/
├─ web/        Next.js-App (alles Visuelle)
├─ plugin/     Java/Paper-Skelett ohne Logik (Etappe 8)
├─ docs/       BUILD-LOG, CREDITS, DB-SCHEMA, ARCHITEKTUR, screenshots/
├─ PLAN.md     Bauplan, wird nicht geändert
└─ README.md
```

## Themes

`realistic` (Standard), `watercolor` und `pixel`, umschaltbar ohne Neuladen.
Das Attribut `data-theme` sitzt am `<html>`-Element.

## Bekannte Lücken

Der Prototyp entsteht in zehn Etappen. Welche fertig sind, steht im BUILD-LOG.
