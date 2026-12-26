# BG Musterstadt von Hand eingeben – Schritt für Schritt

Ziel: die Beispielschule so anlegen, wie eine Schulleitung es täte – alles manuell,
nur Lehrkräfte und Schüler per CSV. Reihenfolge ist wichtig, weil die CSV-Importe auf
vorhandene Fächer (Kürzel) und Attribute (Schlüssel) zugreifen. Die Pflicht-Schritte
dauern etwa zwei Stunden; die Kür-Schritte am Ende sind optional.

Start: `Stundenplan.html` öffnen, *Stammdaten → Einstellungen → Alles leeren*.

---

## 1 · Einstellungen (Stammdaten → Einstellungen)

**Schule**

| Feld | Wert |
| --- | --- |
| Name der Schule | BG Musterstadt |
| Vollzeit-Deputat | 22 |
| Teilzeit-Schwelle | 0,6 |
| Erster Schultag | 07.09.2026 |
| Letzter Schultag | 02.07.2027 |

**Regelparameter**

| Feld | Wert |
| --- | --- |
| Unter-/Mittelstufe bis Jahrgang | 4 |
| Max. Stunden/Tag Unter-/Mittelstufe | 7 |
| Max. Stunden/Tag Oberstufe | 8 |
| Max. Stunden/Tag Lehrkräfte | 7 |
| Hauptfächer bis einschl. Stunde | 4 |

Gewichtungen unverändert lassen.

**Schülerattribute** – die Schlüssel müssen exakt zu den Spalten in `schueler.csv`
passen, die Werte exakt zu den Zellen (Groß-/Kleinschreibung):

| Schlüssel (so eintippen + Enter) | Bezeichnung | Werte (Komma-getrennt) | Sensibel |
| --- | --- | --- | --- |
| religion (vorhanden – Werte ändern) | Religionsbekenntnis | römisch-katholisch, evangelisch, islamisch, ohne Bekenntnis | ja |
| foerderbedarf (vorhanden) | Sonderpädagogischer Förderbedarf | nein, ja | ja |
| wahlpflicht (vorhanden) | – entfernen – | | |
| geschlecht | Geschlecht (Sportgruppen) | w, m | nein |
| lfs2 | 2. lebende Fremdsprache | Französisch, Italienisch, Spanisch | nein |
| wpg | Wahlpflichtgegenstand | Informatik, Psychologie, Biologie, Geschichte | nein |
| mekg | Musik oder Kunst (7./8.) | Musik, Kunst und Gestaltung | nein |

Neue Attribute: in das Feld „Neues Attribut“ den Schlüssel tippen, Enter, dann in der
Zeile Bezeichnung und Werte eintragen.

## 2 · Zeitraster (Stammdaten → Zeitraster)

Vorlage **„Ganztag, 9 Stunden“** anklicken, dann die Zeiten auf 50-Minuten-Einheiten
setzen (optional, der Plan funktioniert auch mit den Vorlagezeiten):

| Std. | Beginn | Ende | Pause danach |
| --- | --- | --- | --- |
| 1 | 08:00 | 08:50 | |
| 2 | 08:55 | 09:45 | Große Pause |
| 3 | 10:00 | 10:50 | |
| 4 | 10:55 | 11:45 | Pause |
| 5 | 11:55 | 12:45 | |
| 6 | 12:50 | 13:40 | Mittagspause |
| 7 | 14:10 | 15:00 | ← „Nachmittag ab hier“ |
| 8 | 15:05 | 15:55 | |
| 9 | 16:00 | 16:50 | |

Tage: Montag bis Freitag.

## 3 · Raumtyp „Werkraum“ (Stammdaten → Räume → Raumtypen)

Unten „Werkraum“ eintippen → Hinzufügen. Die übrigen Typen (Klassenraum, Chemielabor,
Physikraum, Biologieraum, Informatikraum, Sporthalle, Musikraum, Kunstraum) gibt es schon.
Muss vor den Fächern passieren, damit Technik und Design den Typ bekommt.

## 4 · Fächer (Stammdaten → Fächer)

„+ Fach“, dann Zeile ausfüllen. **Das Kürzel muss exakt so lauten**, sonst erkennt der
Lehrkräfte-Import die Fächer nicht.

| Name | Kürzel | Raumtyp | Doppelst. | Hauptfach | Organisation | Familie |
| --- | --- | --- | --- | --- | --- | --- |
| Religion (röm.-kath.) | rk | Klassenraum | | | Teilgruppen | Religion / Ethik |
| Religion (evang.) | re | Klassenraum | | | Teilgruppen | Religion / Ethik |
| Religion (islam.) | ri | Klassenraum | | | Teilgruppen | Religion / Ethik |
| Ethik | Eth | Klassenraum | | | Teilgruppen | Religion / Ethik |
| Deutsch | D | Klassenraum | | ✓ | Klassenverband | |
| Englisch | E | Klassenraum | | ✓ | Klassenverband | |
| Mathematik | M | Klassenraum | | ✓ | Klassenverband | |
| Latein | L | Klassenraum | | ✓ | Klassenverband | |
| Französisch | F | Klassenraum | | ✓ | Teilgruppen | 2. lebende Fremdsprache |
| Italienisch | It | Klassenraum | | ✓ | Teilgruppen | 2. lebende Fremdsprache |
| Spanisch | Sp | Klassenraum | | ✓ | Teilgruppen | 2. lebende Fremdsprache |
| Geschichte und Politische Bildung | GSP | Klassenraum | | | Klassenverband | |
| Geografie und wirtschaftliche Bildung | GWB | Klassenraum | | | Klassenverband | |
| Biologie und Umweltbildung | BU | Biologieraum | | | Klassenverband | |
| Chemie | CH | Chemielabor | ✓ | | Klassenverband | |
| Physik | PH | Physikraum | ✓ | | Klassenverband | |
| Digitale Grundbildung | DGB | Informatikraum | | | Klassenverband | |
| Informatik | INF | Informatikraum | ✓ | | Klassenverband | |
| Musik | ME | Musikraum | | | Klassenverband | |
| Kunst und Gestaltung | KG | Kunstraum | ✓ | | Klassenverband | |
| Technik und Design | TD | Werkraum | ✓ | | Klassenverband | |
| Bewegung und Sport | BSP | Sporthalle | ✓ | | Klassenverband | |
| Psychologie und Philosophie | PP | Klassenraum | | | Klassenverband | |
| Soziales Lernen | SL | Klassenraum | | | Klassenverband | |
| WPG Informatik | wInf | Informatikraum | ✓ | | Teilgruppen | Wahlpflichtgegenstand |
| WPG Psychologie | wPP | Klassenraum | ✓ | | Teilgruppen | Wahlpflichtgegenstand |
| WPG Biologie | wBU | Biologieraum | ✓ | | Teilgruppen | Wahlpflichtgegenstand |
| WPG Geschichte | wGSP | Klassenraum | ✓ | | Teilgruppen | Wahlpflichtgegenstand |

Farben nach Geschmack. „Familie“ bedeutet: Alternativfächer derselben Stundentafel-Zeile
(ein Schüler besucht eines davon) – so rechnet der Stundentafel-Abgleich richtig.

## 5 · Räume (Stammdaten → Räume)

43 Räume, „+ Raum“ je Zeile:

| Räume | Typ | Plätze | Gleichzeitig |
| --- | --- | --- | --- |
| Klasse 1A, 1B, 1C, 2A, 2B, 2C, 3A, 3B, 3C, 4A, 4B, 4C, 5A, 5B, 6A, 6B, 7A, 7B, 8A, 8B | Klassenraum | 30 | 1 |
| Gruppenraum 1, 2, 3, 4 | Klassenraum | 30 | 1 |
| Gruppenraum 5, 6 | Klassenraum | 20 | 1 |
| Physiksaal 1 / Physiksaal 2 | Physikraum | 32 / 30 | 1 |
| Chemiesaal | Chemielabor | 30 | 1 |
| Biologiesaal 1 / Biologiesaal 2 | Biologieraum | 32 / 30 | 1 |
| Informatik 1, Informatik 2 | Informatikraum | 30 | 1 |
| Musiksaal 1 / Musiksaal 2 | Musikraum | 32 / 30 | 1 |
| Zeichensaal 1 / Zeichensaal 2 | Kunstraum | 32 / 30 | 1 |
| Werkraum 1, Werkraum 2 | Werkraum | 30 | 1 |
| Turnsaal 1, 2, 3 | Sporthalle | 40 | 1 |
| Gymnastikraum | Sporthalle | 30 | 1 |

Standort/Gebäude ist frei (z. B. Altbau für 1.–4., Zubau für 5.–8., Turnhalle).

## 6 · Lehrkräfte importieren (Stammdaten → Lehrkräfte → CSV importieren)

`lehrkraefte.csv` wählen → 54 Lehrkräfte mit Kürzel, Deputat und Fächern. Die Meldung
muss **ohne** „… ohne erkanntes Fach“ enden; sonst stimmt ein Fachkürzel aus Schritt 4
nicht.

Optional, zwei Praxisfälle (Zeile aufklappen, Wochen-Matrix):

- **Pfarrer Georg Leitgeb** (Deputat 8, rk): auf die Tagesköpfe **Mo**, **Mi**, **Fr**
  klicken → ganze Tage gesperrt. Notiz: „Nebenamt – nur Di und Do im Haus“.
- Eine beliebige **M/PH-Lehrkraft**: Montag und Freitag die Stunden 5–9 auf „gesperrt“
  klicken (je Zelle zweimal klicken: verfügbar → Wunschfrei → gesperrt). Notiz:
  „Abordnung Bildungsdirektion“.

## 7 · Schüler importieren (Stammdaten → Schüler → CSV importieren)

`schueler.csv` wählen → 508 Schüler. Die 20 Klassen **1A–8B werden dabei automatisch
angelegt** (Jahrgang = Ziffer im Klassennamen). Haken „sensible Attribute anzeigen“
setzen und stichprobenartig prüfen, dass Religion, Geschlecht usw. gefüllt sind – leere
Spalten heißen: Attribut-Schlüssel aus Schritt 1 stimmt nicht.

## 8 · Klassen (Stammdaten → Klassen)

Jede Klasse: Jahrgang prüfen (1A–1C = 1 … 8A/8B = 8) und **Stammraum** zuweisen
(Klasse 1A → Raum „Klasse 1A“ usw.). Klassenlehrkraft kann leer bleiben oder nach
Schritt 9 aus dem Deutsch-Lehrer der Klasse gewählt werden.

## 9 · Stundentafel (Stammdaten → Stundentafel)

Jahrgänge 1 bis 8 anlegen (Zahl eintragen → „+ Jahrgang“), dann die Wochenstunden
eintragen. Alternativfächer (rk/re/ri/Eth, F/It/Sp, die vier WPG) bekommen **jeweils**
die Stundenzahl, gezählt wird pro Familie nur einmal.

| Fach | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| rk, re, ri (je) | 2 | 2 | 2 | 2 | 2 | 2 | 2 | 2 |
| Eth | | | | | 2 | 2 | 2 | 2 |
| D | 4 | 4 | 4 | 4 | 3 | 3 | 3 | 3 |
| E | 4 | 4 | 3 | 3 | 3 | 3 | 3 | 3 |
| L | | | 4 | 3 | 3 | 3 | 3 | 3 |
| F, It, Sp (je) | | | | | 3 | 3 | 3 | 3 |
| M | 4 | 4 | 3 | 3 | 3 | 3 | 3 | 3 |
| GSP | | 2 | 2 | 2 | 1 | 2 | 2 | 2 |
| GWB | 2 | 1 | 2 | 2 | 2 | 1 | 1 | 2 |
| BU | 2 | 2 | 1 | 2 | 2 | 2 | 1 | |
| CH | | | | 2 | | | 2 | 2 |
| PH | | 1 | 2 | 2 | 2 | 2 | 2 | |
| DGB | 1 | 1 | 1 | 1 | | | | |
| INF | | | | | | | | 2 |
| ME | 2 | 2 | 2 | 1 | 2 | 1 | 2 | 2 |
| KG | 2 | 2 | 2 | 2 | 2 | 1 | 2 | 2 |
| TD | 2 | 2 | | | | | | |
| BSP | 4 | 4 | 3 | 3 | 3 | 2 | 2 | 2 |
| PP | | | | | | | 2 | 2 |
| SL | 1 | | | | | | | |
| wInf, wPP, wBU, wGSP (je) | | | | | | 2 | 2 | 2 |
| **Summe** | **30** | **31** | **31** | **32** | **31** | **30** | **33\*** | **33\*** |

\* In der 7./8. Klasse wählen Schüler Musik **oder** Kunst (Kür-Schritt 13). Lässt man
den Schritt weg, haben beide Klassen 2 h ME und 2 h KG, also 35 h – das ist zulässig.

Dann oben rechts **„Anlegen + Lehrkräfte zuweisen“**: legt für jede Klasse alle Fächer
mit Organisation „Klassenverband“ als Lerngruppen an und vergibt Lehrkräfte nach
Lehrbefähigung und freiem Deputat. Erwartung: rund 230 Lerngruppen.

## 10 · Teilgruppen zuweisen (Lerngruppen & Schienen → Teilgruppen zuweisen)

Jede Zeile ist ein Durchgang: Klassen anklicken, Attribut und Wert wählen, „Neue
Lerngruppe“, Name/Fach/Wochenstunden/Max. eintragen, „… Schüler zuweisen“. Steht bei
„Max. Schüler je Gruppe“ 30, entstehen bei mehr Treffern automatisch Gruppen A und B
(beide kommen später in dieselbe Schiene).

**Religion / Ethik – je Klassenstufe k = 1 … 8** (Klassen kA, kB, kC bzw. kA, kB):

| Attribut = Wert | Name | Fach | h | Max. |
| --- | --- | --- | --- | --- |
| Religionsbekenntnis = römisch-katholisch | Religion rk k. Kl. | Religion (röm.-kath.) | 2 | 30 |
| Religionsbekenntnis = evangelisch | Religion ev k. Kl. | Religion (evang.) | 2 | 30 |
| Religionsbekenntnis = islamisch | Religion isl k. Kl. | Religion (islam.) | 2 | 30 |
| nur 5.–8.: Religionsbekenntnis = ohne Bekenntnis | Ethik k. Kl. | Ethik | 2 | 30 |

In der 1.–4. Klasse bekommen „ohne Bekenntnis“ absichtlich keine Gruppe (sie haben in
der Religionsstunde frei).

**2. lebende Fremdsprache – je Klassenstufe 5 … 8** (Klassen kA + kB):

| Attribut = Wert | Name | Fach | h | Max. |
| --- | --- | --- | --- | --- |
| 2. lebende Fremdsprache = Französisch | Französisch k. Kl. | Französisch | 3 | 30 |
| … = Italienisch | Italienisch k. Kl. | Italienisch | 3 | 30 |
| … = Spanisch | Spanisch k. Kl. | Spanisch | 3 | 30 |

**Wahlpflicht – je Klassenstufe 6 … 8** (Klassen kA + kB):

| Attribut = Wert | Name | Fach | h | Max. |
| --- | --- | --- | --- | --- |
| Wahlpflichtgegenstand = Informatik | WPG Informatik k. Kl. | WPG Informatik | 2 | 30 |
| … = Psychologie | WPG Psychologie k. Kl. | WPG Psychologie | 2 | 30 |
| … = Biologie | WPG Biologie k. Kl. | WPG Biologie | 2 | 30 |
| … = Geschichte | WPG Geschichte k. Kl. | WPG Geschichte | 2 | 30 |

Ergebnis: etwa 56 Teilgruppen (plus A/B-Teilungen). Die Tabelle „Teilgruppen im
Überblick“ unten zeigt sie mit Schülerzahl und Klassen.

## 11 · Lehrkräfte auffüllen (Lerngruppen & Schienen → Lerngruppen)

Button **„Lehrkräfte auffüllen“** → alle Teilgruppen erhalten Lehrkräfte mit Lehrbefähigung
und freiem Deputat. Danach Filter „Teilgruppen / Kurse“ setzen und prüfen, dass keine
Gruppe ohne Lehrkraft ist (sonst fehlt Deputat in diesem Fach: Deputat einer Lehrkraft
erhöhen oder eine weitere anlegen).

## 12 · Schienen (Lerngruppen & Schienen → Schienen)

„+ Schiene“, Name eintragen, dann im Feld „+ Teilgruppe koppeln…“ die Gruppen einzeln
wählen:

| Schiene | Gruppen |
| --- | --- |
| Religion/Ethik k. Klasse (k = 1 … 8) | Religion rk k (A und B), ev k, isl k, ab 5.: Ethik k |
| 2. Fremdsprache k. Klasse (k = 5 … 8) | Französisch k, Italienisch k, Spanisch k |
| Wahlpflicht k. Klasse (k = 6 … 8) | WPG Informatik k, Psychologie k, Biologie k, Geschichte k |

15 Schienen. Jede Kachel zeigt den Vollständigkeits-Check: In der Oberstufe sollte „Alle
Schüler … genau einer Gruppe zugewiesen“ stehen; in der 1.–4. Klasse ist die Warnung
„… ohne Gruppe“ für die Schüler ohne Bekenntnis erwartet.

## 13 · Kür (optional)

**Musik oder Kunst in der 7./8. Klasse.** Unter *Lerngruppen* mit Filter „7A“ die
Gruppen „7A ME“ und „7A KG“ löschen (Papierkorb), ebenso für 7B, 8A, 8B. Dann unter
*Teilgruppen zuweisen* je Klassenstufe 7 und 8: Klassen kA + kB, „Musik oder Kunst“ =
Musik → „Musik k. Kl.“, Fach Musik, 2 h, Max. 30; = Kunst und Gestaltung → „Kunst k. Kl.“,
Fach Kunst und Gestaltung, 2 h. Schiene „Musik/Kunst k. Klasse“ mit beiden Gruppen.
Danach „Lehrkräfte auffüllen“.

**Sport nach Geschlecht (z. B. nur 1A).** Gruppe „1A BSP“ löschen. *Teilgruppen
zuweisen*: Klasse 1A, Geschlecht = w → „1A BSP Mädchen“, Fach Bewegung und Sport, 4 h;
Geschlecht = m → „1A BSP Knaben“. Schiene „Sport 1A“ mit beiden Gruppen; „Lehrkräfte
auffüllen“. Jetzt braucht die 1A zwei Hallen und zwei Lehrkräfte gleichzeitig.

## 14 · Kontrolle vor dem Rechnen

- *Stammdaten → Stundentafel*, Abgleich unten: alle 20 Klassen „vollständig“ (bei
  ausgelassener Kür zeigt 7./8. „ME 2 h statt …“ nicht an – beides zählt als erfüllt).
- *Planung → rechts „Prüfung“*: Abschnitt „Stammdaten“ sollte nur die erwarteten
  Schienen-Warnungen (ohne Bekenntnis) zeigen. Fehler wie „kein Raum vom Typ …“ oder
  „Deputat überschritten“ hier beheben.

## 15 · Rechnen und durchspielen

1. *Solver & Szenarien → Solver starten*, 45–60 Sekunden, „Alles neu berechnen“.
2. Ergebnis ansehen: harte Verstöße, Strafpunkte, unverteilte Einheiten. „In aktiven
   Entwurf übernehmen“.
3. *Planung*: Klasse 1A im Raster, Religionsschiene am Tagesrand? Lehrkraft Pfarrer
   Leitgeb nur Di/Do? Eine Stunde ziehen, Ampel und Begründung beobachten, Ringtausch
   ausprobieren, eine Stunde fixieren, Rückgängig.
4. *Szenarien & Freigabe*: Entwurf duplizieren, im Duplikat etwas ändern, vergleichen,
   einen davon live schalten.
5. Kopfzeile: als Lehrkraft (z. B. Leitgeb) und als Schüler der 7A anmelden – nur
   eigene Kurse sichtbar, iCal laden, Freie Räume suchen, Wünsche eintragen.
6. *Export & Druck*: Klassenpläne als PDF, Stundenplan-CSV, JSON-Sicherung anlegen
   (damit die Eingabe nicht verloren geht).
