# Beispieldaten „BG Musterstadt“ – Testanleitung

Ein österreichisches Gymnasium (AHS-Langform) als kompletter Datensatz, ohne fertigen Plan.
Du spielst ihn ein, prüfst die Stammdaten und lässt den Solver rechnen.

## Woher die Zahlen kommen

- Stundentafel: offizielle AHS-Stundentafel laut AK-Wien-Broschüre „Schulfächer-Navi“
  (Gymnasium Unterstufe 29–32 h, Oberstufe 29–33 h plus 6 h Wahlpflicht) und die
  veröffentlichte Stundentafel 2025/26 des BG/BRG Keimgasse Mödling (Unterstufe
  30 | 31 | 31 | 32, Oberstufe Gymnasium 31 | 29 | 33 | 33).
- Lehrverpflichtung: pädagogischer Dienst, 22 Unterrichtsstunden bei Vollzeit; rund ein
  Drittel der Lehrkräfte in Teilzeit (11–16 h, je ein fixer freier Tag).
- Zeitraster: 50-Minuten-Einheiten ab 8:00 mit großer Pause nach der 2. Stunde und
  Mittagspause nach der 6., wie an Wiener AHS üblich; Schuljahr 7.9.2026–2.7.2027.
- Alle Namen sind erfunden.

## Was drin ist

| | |
| --- | --- |
| Klassen | 20: Unterstufe dreizügig (1A–4C), Oberstufe zweizügig (5A–8B) |
| Schüler | 508 mit Attributen Religionsbekenntnis, Geschlecht, 2. Fremdsprache, Wahlpflicht, Musik/Kunst |
| Lehrkräfte | 54 mit typischen Fächerkombinationen, Sperrzeiten und Wunschfrei |
| Räume | 20 Klassenräume, 8 Gruppenräume, Physik 1–2, Chemie, Biologie 1–2, Informatik 1–2, Musik 1–2, Zeichensaal 1–2, Werkraum 1–2, Turnsaal 1–3 + Gymnastikraum |
| Lerngruppen | 311, davon Klassenkurse laut Stundentafel und Teilgruppen |
| Schienen | 37: Religion/Ethik je Klassenstufe, Sport je Klasse (Mädchen/Knaben gleichzeitig), 2. Fremdsprache 5.–8. (F/It/Sp), Wahlpflicht 6.–8., Musik oder Kunst 7./8. |

Eingebaute Praxisfälle, an denen man Planung und Solver gut beobachten kann:

- **Pfarrer Georg Leitgeb** (röm.-kath. Religion, 8 h) ist nur Dienstag und Donnerstag im Haus.
- **Eine Mathematik/Physik-Lehrkraft** ist an die Bildungsdirektion abgeordnet und Montag
  sowie Freitag ab 12:00 gesperrt (Notiz bei der Lehrkraft).
- **„Ohne Bekenntnis“ in der Unterstufe** hat während der Religionsschiene frei. Der
  Vollständigkeits-Check meldet diese Schüler als „ohne Gruppe“ – das ist gewollt. Weil
  die Unterstufe keine Hohlstunden haben darf, muss die Religionsschiene am Tagesrand
  liegen; in der Oberstufe gibt es stattdessen Ethik.
- **Sport nach Geschlecht geteilt**: zwei Gruppen pro Klasse mit zwei Lehrkräften und zwei
  Hallen gleichzeitig, als Schiene gekoppelt.
- Große Teilgruppen (z. B. röm.-kath. Religion eines Jahrgangs) sind in A/B geteilt, weil
  kein Raum mehr als 32 Plätze hat.

## Variante A – komplette Schule einspielen (JSON)

1. App öffnen (`Stundenplan.html` oder `npm run dev`).
2. *Stammdaten → Einstellungen → Sicherung laden* und `bg-musterstadt.json` wählen.
   Die Beispielschule aus der App wird dabei ersetzt – vorher ggf. eine eigene Sicherung
   anlegen.
3. *Stammdaten → Stundentafel*: der Abgleich sollte für alle Klassen „vollständig“ zeigen.
   *Lerngruppen & Schienen → Schienen*: Vollständigkeit prüfen (erwartete Warnungen nur
   bei „ohne Bekenntnis“ in 1.–4. Klasse).
4. *Planung → Prüfung*: Stammdaten-Hinweise durchsehen (Deputat, Räume, Lehrbefähigung).
5. *Solver & Szenarien → Solver starten*, 30–60 Sekunden, „Alles neu berechnen“.
6. Ergebnis in den Entwurf übernehmen, im Board Klassen-, Lehrer- und Raumpläne ansehen,
   Stunden verschieben, Tauschvorschläge und Fixierungen ausprobieren.
7. *Szenarien & Freigabe → Live schalten*, dann in der Kopfzeile als Lehrkraft oder
   Schüler anmelden.

## Variante B – nur Listen importieren (CSV)

Zum Testen des CSV-Imports in eine bestehende Schule:

- *Stammdaten → Schüler → CSV importieren* mit `schueler.csv`
  (Spalten `Nachname;Vorname;Klasse;religion;geschlecht;lfs2;wpg;mekg;foerderbedarf`;
  unbekannte Klassen werden angelegt).
- *Export & Druck → Lehrkräfte importieren* mit `lehrkraefte.csv`
  (`Kürzel;Name;Deputat;Fächer` – Fächer als Kürzel, Komma-getrennt; passende Fächer
  müssen vorher angelegt sein, sonst bleiben sie leer).

Danach fehlen noch Räume, Stundentafel und Lerngruppen – dafür eignet sich
*Stundentafel → Anlegen + Lehrkräfte zuweisen* und *Teilgruppen zuweisen*.

## Datensatz neu erzeugen

`npm run example:ahs` schreibt die drei Dateien aus `scripts/generate-example-ahs.ts`
neu; dort lassen sich Klassenzahl, Stundentafel, Raumbestand und Teilzeitquote ändern.

## Echte Benchmark-Instanzen

Für Vergleiche mit der Forschung gibt es das XHSTT-Archiv der International Timetabling
Competition 2011 (Universität Twente) mit echten Schulen aus Brasilien, England,
Finnland, Griechenland, Italien, den Niederlanden und Südafrika, z. B. „Kottenpark2005“
(78 Lehrkräfte, 42 Räume, 26 Klassen, 1235 Events) oder „GEPRO“ (132 Lehrkräfte,
2675 Events). Die Daten liegen als XML in einem eigenen Format (Events, Resources,
Constraints) vor; ein Importer dafür wäre ein eigener nächster Schritt.
