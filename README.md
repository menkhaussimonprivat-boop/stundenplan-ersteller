# Stundenplan Schulleitung

Webapp, mit der eine Schulleitung den Stundenplan der ganzen Schule erstellt: Stammdaten,
Lerngruppen und Schienen, ein interaktives Planungs-Board mit Echtzeit-Kollisionsprüfung,
ein Solver im Web Worker, Szenarien mit Freigabe, Rollenansichten für Lehrkräfte und
Schüler sowie CSV-, iCal- und Druck-Exporte.

Alles läuft lokal im Browser – es wird kein Server benötigt. Die Daten liegen im
localStorage des Browsers und lassen sich als JSON sichern und wieder laden.

## Schnellstart

**Ohne Installation:** `Stundenplan.html` per Doppelklick öffnen (Chrome, Edge, Safari
oder Firefox). Die Datei enthält die komplette App inklusive Beispielschule.

**Online:** Jeder Push auf `main` wird getestet und auf GitHub Pages veröffentlicht
(`.github/workflows/pages.yml`). Einmalig unter *Settings → Pages → Source* „GitHub Actions“
wählen; im Gratis-Tarif muss das Repository dafür öffentlich sein. Die Seite enthält nur die
App: eingegebene Schuldaten bleiben im Browser des jeweiligen Geräts und wandern per
*Stammdaten → Einstellungen → Sicherung (JSON)* auf ein anderes.

**Für die Entwicklung** (Node.js 20 oder neuer):

```bash
npm install
npm run dev            # http://localhost:5173
npm test               # Regelwerk- und Solver-Tests (vitest)
npm run build          # dist/ für einen Webserver
npm run build:single   # dist-single/index.html – die eine HTML-Datei
npm run solve:demo     # Beispielschule lösen und src/domain/demo-plan.json erneuern
```

Beim ersten Start ist die Beispielschule „Gymnasium am Stadtpark“ geladen (13 Klassen,
337 Schüler, 26 Lehrkräfte, 31 Räume, 177 Lerngruppen, 10 Schienen) mit einem bereits
berechneten Entwurf. Unter *Stammdaten → Einstellungen → Alles leeren* beginnt man mit
der eigenen Schule.

## Was die App kann

| Modul | Umsetzung |
| --- | --- |
| **A Stammdaten** | Zeitraster-Konfigurator (Tage, Stunden, Pausen, Nachmittag), Fächer mit Raumtyp/Doppelstunden/Hauptfach/Organisation, Lehrkräfte mit Deputat, Lehrbefähigung und Wochen-Matrix (verfügbar / Wunschfrei / gesperrt), Raum-Katalog mit Typen, Kapazität, Standort und teilbaren Hallen, Klassen mit Stammraum, Schüler mit Attributen und CSV-Import, Stundentafel je Jahrgang mit Soll/Ist-Abgleich |
| **B Kurssystem** | Klassenkurse automatisch aus der Stundentafel anlegen (inkl. Lehrkraft-Zuweisung nach Deputat), Teilgruppen regelbasiert nach Attributen klassenübergreifend zuweisen, Schienen koppeln, Vollständigkeits-Check (Schüler ohne Gruppe, Doppelmitgliedschaft, ungleiche Stunden) |
| **C Planungs-Board** | Perspektiven Klasse / Lehrkraft / Raum / Schüler, verlinkte Nebenansichten (Lehrer- und Raumplan der gewählten Stunde), Backlog mit Filtern, Drag & Drop mit Ampel-Einfärbung und Begründung (grün / gelb / rot), Ringtausch-Assistent mit 2er- und 3er-Ketten, Fixieren, erzwungene Platzierung mit Warnflagge (⌥ Alt beim Ablegen), Undo/Redo (100 Schritte), Prüfungs-Panel mit allen Verstößen |
| **D Solver** | Konstruktionsheuristik + Late-Acceptance-Suche im Web Worker, Fortschritt live, Abbrechen mit bester Lösung, Teil- oder Vollautomatik, Ergebnis als neues Szenario oder in den Entwurf übernehmen; Szenarien vergleichen und live schalten |
| **Rollen** | Rollen-Simulation in der Kopfzeile: Lehrkräfte sehen eigenen Plan, Klassen- und Raumpläne, Freie-Räume-Finder und ein Self-Service-Formular für Sperrzeiten; Schüler sehen nur ihre Klasse und ihre eigenen Kurse; nur freigegebene Pläne sind sichtbar |
| **Schnittstellen** | CSV für Schüler und Lehrkräfte (Import/Export), Stundenplan-CSV, GPU001-Unterrichtsexport im Untis-Spaltenlayout, iCal-Feeds je Lehrkraft/Klasse/Schüler/Raum, druckfertige Klassen-, Lehrer- und Raumpläne (Türschild) über den Browser-Druckdialog, JSON-Komplettsicherung |

### Regelwerk

Harte Regeln (dürfen im Plan nicht verletzt sein) und weiche Regeln (Strafpunkte, Gewichte
unter *Einstellungen*) sind in `src/domain/validate.ts` (Board, Prüfung, Tausch) und
`src/solver/solver.ts` (inkrementell für die Suche) umgesetzt:

- HC-01 Lehrer-Doppelbelegung · HC-02 Schüler-Doppelbelegung über Klasse und Kurse ·
  HC-03 Raum-Doppelbelegung (Ausnahme teilbare Hallen) · HC-04 Raumtyp und Kapazität ·
  HC-05 Lehrer-Sperrzeiten · HC-06 Schienen-Synchronität · HC-07 keine Hohlstunden in
  Unter-/Mittelstufe
- SC-01 Springstunden · SC-02 Fach mehrfach am Tag · SC-03 Tageshöchstlast · SC-04
  Hauptfächer vormittags · SC-05 freier Tag bei Teilzeit · Wunschfrei · Doppelstunde über
  der Mittagspause · Hohlstunden in der Oberstufe

HC-06 ist konstruktiv gelöst: eine Schiene ist im Board und im Solver *eine* Einheit, die
alle gekoppelten Gruppen gleichzeitig enthält. HC-07 wird beim manuellen Ziehen gelb
angezeigt, solange die Lücke noch mit unverteilten Stunden der Klasse geschlossen werden
kann, und rot, sobald nichts mehr übrig ist; in der Prüfung und beim Live-Schalten zählt
eine offene Hohlstunde immer als harter Verstoß.

## Architektur

```
src/
  domain/      Datenmodell, Einheiten, Profile, Regelwerk, Tausch, Checks, Exporte, Demo
  solver/      Solver (reines TypeScript), Worker, Haupt-Thread-Client
  store/       Zustand-Store mit Persistenz, Undo/Redo, Szenarien, Rollen
  ui/          React-Oberfläche (Board, Stammdaten, Lerngruppen, Solver, Export, Rollen)
scripts/       solve-demo.ts – Demo-Plan berechnen
```

**Planungseinheit statt Einzelstunde.** Aus Lerngruppen werden Einheiten abgeleitet
(`domain/units.ts`): Einzelstunden, Doppelstunden bei Doppelstunden-Pflicht und
Schienen-Einheiten mit allen gekoppelten Gruppen. Platzierungen (`Placement`) hängen an
Einheiten und tragen je Gruppe den Raum.

**Schülerprofile.** Schüler einer Klasse mit identischer Teilgruppen-Kombination (z. B.
7b + Reli ev + Französisch) werden zu einem Profil zusammengefasst (`domain/model.ts`).
Schüler-Doppelbelegung und Hohlstunden werden pro Profil geprüft – exakt wie pro Schüler,
aber um Größenordnungen schneller. Das ist auch der Grund, warum der Solver Kurse, die
nur Teile einer Klasse betreffen, an den Rand des Tages legt.

**Solver.** `solver/solver.ts` hält Belegungen und Teil-Scores in typisierten Arrays und
aktualisiert nach jedem Zug nur die betroffenen Lehrer-Tage, Profil-Tage, Räume und
Gruppen. Ablauf: fixierte Stunden setzen → Konstruktion (Schienen, Doppelstunden und
Einheiten mit wenigen zulässigen Slots zuerst, jeweils bester Slot) → Late Acceptance Hill
Climbing mit Verschiebe-, Klassen-Tausch- und Lehrer-Tausch-Zügen, bevorzugt an
Einheiten mit Verstößen → beste Lösung wiederherstellen → Einheiten mit verbleibenden
Kollisionen ins Backlog legen. Auf der Beispielschule werden rund 150 000 Züge pro
Sekunde bewertet; ein konfliktfreier Plan steht nach wenigen Sekunden. Der Worker
streamt den Fortschritt und kann jederzeit gestoppt werden.

**Datenschutz.** Religions- und Förderattribute sind als sensibel markiert: sie werden in
Lehrer- und Schüleransichten nie angezeigt, in der Schülerliste nur auf Wunsch
eingeblendet, und jeder Abruf sowie jede Sammelzuweisung nach einem sensiblen Attribut
landet im Audit-Log (*Einstellungen*). Da alles lokal im Browser bleibt, gibt es keine
Datenübertragung; bei einem späteren Server-Betrieb sind Mandantentrennung,
Verschlüsselung ruhender Daten und ein echtes Login zu ergänzen.

## Grenzen und Ausbau

- **Rollen** sind eine Simulation ohne Anmeldung (Auswahl in der Kopfzeile). Für den
  Betrieb mit vielen Nutzern gehört ein Backend mit Authentifizierung, Rollen und
  Audit-Log davor; die Oberfläche ist dafür vorbereitet (Live-Plan vs. Entwürfe, Sichten
  je Rolle).
- **Solver-Alternative.** Das Modell (Einheiten, Profile, Slots, Räume) lässt sich
  1:1 an einen CP-SAT-Solver (OR-Tools) oder Timefold übergeben, wenn ein Server
  vorhanden ist; der eingebaute Solver bleibt als schnelle Vorschau nützlich.
- **GPU001** deckt die wichtigsten Spalten ab (U-Nr, Wochenstunden, Klasse, Lehrer,
  Fach, Fachraum, Stammraum). Weitere Untis-Dateien (Klassen, Lehrer, Räume) sind nach
  demselben Muster in `domain/exports.ts` ergänzbar.
- **Teilgruppen ohne Schülerlisten** werden nicht gegen Schüler-Kollisionen geprüft –
  für Religion, Wahlpflicht und Förderkurse sollten die Schüler zugewiesen sein.
- Die eingebettete Online-Vorschau kann keine Dateien herunterladen und nicht drucken;
  die lokale App (HTML-Datei oder `npm run dev`) kann beides.
