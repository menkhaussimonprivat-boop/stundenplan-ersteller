# CLAUDE.md

Stundenplan-Ersteller: Webapp, mit der eine Schulleitung den Stundenplan der ganzen Schule erstellt.
React, TypeScript und Vite, ohne Server. Beschreibung, Regelwerk und Architektur: `README.md`.

## Testen

```bash
npm ci          # einmalig
npm test        # Regelwerk- und Solver-Tests
npm run build   # Typprüfung und Build
npm run dev     # http://localhost:5173
```

## Regeln

- **Niemals echte Schuldaten committen** (Namen, Religion, Förderbedarf, JSON-Sicherungen aus der App). Das Repository
  kann öffentlich sein. `beispieldaten/` und die Beispielschule enthalten nur erfundene Personen.
- **Vor jeder Arbeit `git pull --rebase`**, weil von mehreren Geräten aus gearbeitet wird.
- **Vor jedem Commit `npm test` und `npm run build` ausführen.**
- **Fertige Änderungen direkt auf `main` committen und pushen.** Der Push veröffentlicht die Seite von selbst
  (`.github/workflows/pages.yml`), sofern die Tests bestehen.
- Nach Änderungen an der App `npm run build:single` ausführen und `dist-single/index.html` nach `Stundenplan.html`
  kopieren, damit die Offline-Fassung denselben Stand hat.
- Regeln stehen doppelt: `src/domain/validate.ts` (Board, Prüfung) und `src/solver/solver.ts` (Suche). Immer beide ändern.
- Die Daten der Nutzer liegen im `localStorage` unter `stundenplan-schulleitung-v1`. Ältere Stände müssen ladbar bleiben
  (Ergänzung fehlender Felder in `src/store/store.ts`).
- Antworten und Commit-Nachrichten auf Deutsch, im Stil „Bereich: was sich ändert“.
