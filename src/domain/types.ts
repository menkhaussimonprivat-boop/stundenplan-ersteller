// Domänenmodell – entspricht Abschnitt 1 der Anforderungen.
// Die administrative Stammklasse (BaseClass) ist strikt von der Lerngruppe
// (TeachingGroup) getrennt; paralleler Unterricht wird über Schienen
// (ParallelBand) gekoppelt.

export type ID = string;

/** Ein Zeitslot = Wochentag + Unterrichtsstunde. Tage sind 0-basiert (0 = Montag). */
export interface SlotRef {
  day: number;
  period: number; // 1-basiert
}

export interface Period {
  index: number; // 1-basiert
  start: string; // "07:50"
  end: string; // "08:35"
}

export interface TimeGrid {
  /** Unterrichtstage, 0 = Montag … 5 = Samstag */
  days: number[];
  periods: Period[];
  /** Pausen nach einer Stunde, z. B. { 2: "Große Pause", 6: "Mittagspause" } */
  breaksAfter: Record<number, string>;
  /** Erste Nachmittagsstunde (nur Darstellung / Doppelstunden-Prüfung) */
  afternoonFrom?: number;
}

export type RoomType = string; // 'standard' | 'chemie' | 'physik' | 'biologie' | 'informatik' | 'sport' | 'musik' | 'kunst' | …

export interface RoomTypeDef {
  id: RoomType;
  label: string;
}

export interface Subject {
  id: ID;
  name: string;
  short: string;
  color: string; // Hex
  roomType: RoomType;
  doubleLessons: boolean; // Doppelstunden-Pflicht
  core: boolean; // Hauptfach (SC-04)
  /** 'class' = im Klassenverband, 'subgroup' = Teilgruppen/Schienen (Religion, Wahlpflicht) */
  groupMode: 'class' | 'subgroup';
  /** Alternativfächer derselben Stundentafel-Zeile, z. B. "Religion / Ethik" oder "2. Fremdsprache" */
  family?: string;
}

export type AvailabilityState = 'preferred_free' | 'blocked';

export interface Teacher {
  id: ID;
  name: string;
  short: string;
  /** Vertragsdeputat in Wochenstunden */
  deputat: number;
  subjectIds: ID[]; // Lehrbefähigung
  /** Schlüssel "day-period"; nicht vorhandene Slots sind verfügbar */
  availability: Record<string, AvailabilityState>;
  note?: string;
}

export interface Room {
  id: ID;
  name: string;
  capacity: number;
  type: RoomType;
  building?: string;
  /** Wie viele Lerngruppen gleichzeitig (Dreifach-Sporthalle = 3) */
  parallelCapacity: number;
  /** Gesperrte Slots, z. B. wenn eine andere Schule die Halle nutzt. Schlüssel "day-period"; fehlende Slots sind verfügbar */
  availability?: Record<string, 'blocked'>;
}

export interface BaseClass {
  id: ID;
  name: string; // "7b"
  grade: number; // Jahrgangsstufe
  teacherId?: ID; // Klassenlehrkraft
  roomId?: ID; // Stammraum
  /** gesetzt = Sammelangabe: nur Zahlen, keine Namensliste (Datenschutz) */
  headcount?: ClassHeadcount;
  /** Zweig der ganzen Klasse ('' = ausdrücklich ohne Zweig, undefined = noch nicht gewählt) */
  track?: string;
  /** Schüler verschiedener Zweige; die Anzahl je Zweig steht im Merkmal TRACK_KEY */
  mixedTracks?: boolean;
}

/** Merkmal, dessen Werte die Zweige der Schule sind (Pflege unter „Stundentafel“) */
export const TRACK_KEY = 'zweig';

/** Sammelangabe einer Klasse: Schülerzahl und Anzahl je Merkmalswert */
export interface ClassHeadcount {
  total: number;
  counts: Record<string, Record<string, number>>; // 'religion' → { evangelisch: 9, … }
}

export interface AttributeDef {
  key: string; // 'religion'
  label: string;
  options: string[];
  /** Art. 9 DSGVO – wird in Lehrer-/Schüleransichten ausgeblendet und protokolliert */
  sensitive: boolean;
}

export interface Student {
  id: ID;
  firstName: string;
  lastName: string;
  classId: ID;
  attributes: Record<string, string>;
}

export interface TeachingGroup {
  id: ID;
  name: string; // "7b Mathe" oder "Reli ev Jg7"
  subjectId: ID;
  teacherIds: ID[]; // Team-Teaching möglich
  weeklyHours: number;
  /** gesetzt = ganze Stammklasse; sonst explizite Mitglieder über studentIds */
  classId?: ID;
  studentIds: ID[];
  /** Mitglieder aus Klassen mit Sammelangabe: classId → Anzahl */
  classCounts?: Record<ID, number>;
  /** Merkmal, nach dem die Anzahlen gebildet wurden (zum Abgleich bei Änderungen) */
  countSource?: { attribute: string; value: string };
  bandId?: ID;
  preferredRoomId?: ID;
  /**
   * Zweigkurs, den die App für gemischte Klassen aus der Stundentafel anlegt. Kurse desselben
   * Zweigs und Teils laufen in ihrer Schiene nacheinander, die anderer Zweige gleichzeitig.
   */
  track?: { name: string; grade: number; part: number };
  /** Freiwilliges Wahlfach außerhalb der Stundentafel. Zahl und Jahrgänge gelten, solange keine Schüler zugewiesen sind. */
  elective?: { grades: number[]; size: number };
}

export interface ParallelBand {
  id: ID;
  name: string;
  groupIds: ID[];
}

/** Stundentafel-Vorlage pro Jahrgang */
export interface Curriculum {
  grade: number;
  hours: Record<ID, number>; // subjectId → Wochenstunden, gilt für alle
  /** Zweige dieses Jahrgangs: nur die Stunden, die von `hours` abweichen */
  trackHours?: Record<string, Record<ID, number>>;
}

/**
 * Platzierte Planungseinheit. Eine Einheit ist entweder eine Einzel-/Doppelstunde
 * einer Lerngruppe oder eine ganze Schiene (alle Gruppen gleichzeitig).
 */
export interface Placement {
  unitId: string;
  day: number;
  period: number; // Startstunde
  rooms: Record<ID, ID>; // groupId → roomId ('' = kein Raum)
  pinned?: boolean;
  /** Von der Schulleitung trotz harter Konflikte erzwungen (Warnflagge) */
  forced?: boolean;
}

export interface Scenario {
  id: ID;
  name: string;
  createdAt: string;
  placements: Placement[];
}

export interface SoftWeights {
  teacherGap: number; // SC-01
  sameSubjectDay: number; // SC-02
  dailyLoad: number; // SC-03
  coreAfternoon: number; // SC-04
  partTimeFreeDay: number; // SC-05
  teacherPreference: number; // Wunschfrei
  upperGradeGap: number; // Hohlstunden Oberstufe (nur weich)
  doubleOverLunch: number;
}

export interface SchoolSettings {
  schoolName: string;
  fullTimeDeputat: number; // z. B. 25
  yearStart: string; // ISO-Datum des ersten Schultags (für iCal)
  yearEnd: string;
  /** Jahrgänge bis einschließlich … gelten als Unter-/Mittelstufe (HC-07, SC-03) */
  lowerGradesUpTo: number;
  maxDailyLower: number; // SC-03
  maxDailyUpper: number;
  maxDailyTeacher: number;
  /** Hauptfächer bevorzugt bis einschließlich dieser Stunde (SC-04) */
  corePeriodsUpTo: number;
  partTimeThreshold: number; // 0.6 → SC-05
  /** Erfassung neuer Klassen: Namensliste oder Sammelangabe */
  newClassMode: 'list' | 'summary';
  weights: SoftWeights;
}

export interface AuditEntry {
  ts: string;
  actor: string;
  action: string;
}

export interface SchoolData {
  version: 1;
  settings: SchoolSettings;
  grid: TimeGrid;
  roomTypes: RoomTypeDef[];
  attributeDefs: AttributeDef[];
  subjects: Subject[];
  teachers: Teacher[];
  rooms: Room[];
  classes: BaseClass[];
  students: Student[];
  groups: TeachingGroup[];
  bands: ParallelBand[];
  curricula: Curriculum[];
  scenarios: Scenario[];
  activeScenarioId: ID;
  liveScenarioId?: ID;
  auditLog: AuditEntry[];
}

export const DAY_NAMES = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
export const DAY_SHORT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

export const slotKey = (day: number, period: number) => `${day}-${period}`;

export const DEFAULT_WEIGHTS: SoftWeights = {
  teacherGap: 3,
  sameSubjectDay: 4,
  dailyLoad: 5,
  coreAfternoon: 2,
  partTimeFreeDay: 6,
  teacherPreference: 2,
  upperGradeGap: 2,
  doubleOverLunch: 3,
};

export const DEFAULT_SETTINGS: SchoolSettings = {
  schoolName: 'Meine Schule',
  fullTimeDeputat: 25,
  yearStart: '2026-09-07',
  yearEnd: '2027-07-16',
  lowerGradesUpTo: 10,
  maxDailyLower: 6,
  maxDailyUpper: 8,
  maxDailyTeacher: 8,
  corePeriodsUpTo: 4,
  partTimeThreshold: 0.6,
  newClassMode: 'list',
  weights: DEFAULT_WEIGHTS,
};

export const DEFAULT_GRID: TimeGrid = {
  days: [0, 1, 2, 3, 4],
  periods: [
    { index: 1, start: '07:50', end: '08:35' },
    { index: 2, start: '08:40', end: '09:25' },
    { index: 3, start: '09:45', end: '10:30' },
    { index: 4, start: '10:35', end: '11:20' },
    { index: 5, start: '11:35', end: '12:20' },
    { index: 6, start: '12:25', end: '13:10' },
    { index: 7, start: '14:00', end: '14:45' },
    { index: 8, start: '14:50', end: '15:35' },
    { index: 9, start: '15:40', end: '16:25' },
  ],
  breaksAfter: { 2: 'Große Pause', 4: 'Pause', 6: 'Mittagspause' },
  afternoonFrom: 7,
};

export const DEFAULT_ROOM_TYPES: RoomTypeDef[] = [
  { id: 'standard', label: 'Klassenraum' },
  { id: 'chemie', label: 'Chemielabor' },
  { id: 'physik', label: 'Physikraum' },
  { id: 'biologie', label: 'Biologieraum' },
  { id: 'informatik', label: 'Informatikraum' },
  { id: 'sport', label: 'Sporthalle' },
  { id: 'musik', label: 'Musikraum' },
  { id: 'kunst', label: 'Kunstraum' },
];

export const GENDER_ATTRIBUTE: AttributeDef = { key: 'geschlecht', label: 'Geschlecht', options: ['weiblich', 'männlich', 'divers'], sensitive: false };

export function emptySchool(): SchoolData {
  return {
    version: 1,
    settings: { ...DEFAULT_SETTINGS, weights: { ...DEFAULT_WEIGHTS } },
    grid: JSON.parse(JSON.stringify(DEFAULT_GRID)),
    roomTypes: DEFAULT_ROOM_TYPES.map((r) => ({ ...r })),
    attributeDefs: [
      GENDER_ATTRIBUTE,
      { key: 'religion', label: 'Religion / Ethik', options: ['katholisch', 'evangelisch', 'muslimisch', 'ethik'], sensitive: true },
      { key: 'wahlpflicht', label: 'Wahlpflichtfach', options: ['Französisch', 'Latein'], sensitive: false },
      { key: 'foerderbedarf', label: 'Förderbedarf', options: ['nein', 'ja'], sensitive: true },
    ],
    subjects: [],
    teachers: [],
    rooms: [],
    classes: [],
    students: [],
    groups: [],
    bands: [],
    curricula: [],
    scenarios: [{ id: 'sc-1', name: 'Entwurf 1', createdAt: new Date().toISOString(), placements: [] }],
    activeScenarioId: 'sc-1',
    auditLog: [],
  };
}
