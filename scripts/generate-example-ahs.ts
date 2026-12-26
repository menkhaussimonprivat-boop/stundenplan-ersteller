// Beispieldatensatz "BG Musterstadt" – eine österreichische AHS-Langform (Gymnasium),
// modelliert nach der offiziellen AHS-Stundentafel (Lehrplan 2023, AK-Wien-Broschüre
// "Schulfächer-Navi") und der veröffentlichten Stundentafel 2025/26 des BG/BRG
// Keimgasse Mödling. Namen von Personen sind erfunden.
//
// Aufruf: npx tsx scripts/generate-example-ahs.ts
// Ausgabe: beispieldaten/bg-musterstadt.json (Komplett-Import), schueler.csv, lehrkraefte.csv

import { mkdirSync, writeFileSync } from 'node:fs';
import type { BaseClass, Curriculum, ID, ParallelBand, Room, SchoolData, Student, Subject, Teacher, TeachingGroup } from '../src/domain/types';
import { emptySchool, slotKey } from '../src/domain/types';
import { autoAssignTeachers, generateClassGroups } from '../src/domain/checks';
import { studentsToCsv, teachersToCsv } from '../src/domain/exports';

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = rng(20262027);
const pick = <T,>(arr: T[]) => arr[Math.floor(rand() * arr.length)];
const chance = (p: number) => rand() < p;

const FIRST_W = ['Anna', 'Lena', 'Sophie', 'Emma', 'Laura', 'Hannah', 'Marie', 'Lea', 'Elif', 'Amira', 'Sara', 'Mia', 'Valentina', 'Johanna', 'Magdalena', 'Katharina', 'Nora', 'Leonie', 'Lara', 'Melisa', 'Ayse', 'Zeynep', 'Julia', 'Clara', 'Paula', 'Isabella', 'Theresa', 'Alina', 'Victoria', 'Lisa'];
const FIRST_M = ['Lukas', 'Tobias', 'Jakob', 'Paul', 'David', 'Felix', 'Elias', 'Maximilian', 'Noah', 'Emir', 'Leon', 'Jonas', 'Simon', 'Moritz', 'Julian', 'Florian', 'Fabian', 'Matteo', 'Samuel', 'Ali', 'Mehmet', 'Luca', 'Raphael', 'Sebastian', 'Valentin', 'Niklas', 'Benjamin', 'Alexander', 'Philipp', 'Timo'];
const LAST = ['Gruber', 'Huber', 'Bauer', 'Wagner', 'Müller', 'Pichler', 'Steiner', 'Moser', 'Mayer', 'Hofer', 'Leitner', 'Berger', 'Fuchs', 'Eder', 'Fischer', 'Schmid', 'Winkler', 'Weber', 'Schwarz', 'Maier', 'Schneider', 'Reiter', 'Mayr', 'Schmidt', 'Wimmer', 'Egger', 'Brunner', 'Lang', 'Baumgartner', 'Auer', 'Binder', 'Lechner', 'Wolf', 'Wallner', 'Aigner', 'Ebner', 'Koller', 'Lehner', 'Haas', 'Schuster', 'Yilmaz', 'Kaya', 'Demir', 'Novak', 'Horvath', 'Kovac', 'Petrovic', 'Nguyen', 'Öztürk', 'Celik'];

// ---------- Fächer (Kürzel wie in österreichischen Stundenplänen üblich) ----------
const SUBJECTS: Subject[] = [
  { id: 'rk', name: 'Religion (röm.-kath.)', short: 'rk', color: '#9a7d0a', roomType: 'standard', doubleLessons: false, core: false, groupMode: 'subgroup', family: 'Religion / Ethik' },
  { id: 're', name: 'Religion (evang.)', short: 're', color: '#b7950b', roomType: 'standard', doubleLessons: false, core: false, groupMode: 'subgroup', family: 'Religion / Ethik' },
  { id: 'ri', name: 'Religion (islam.)', short: 'ri', color: '#7d6608', roomType: 'standard', doubleLessons: false, core: false, groupMode: 'subgroup', family: 'Religion / Ethik' },
  { id: 'eth', name: 'Ethik', short: 'Eth', color: '#6e5a00', roomType: 'standard', doubleLessons: false, core: false, groupMode: 'subgroup', family: 'Religion / Ethik' },
  { id: 'd', name: 'Deutsch', short: 'D', color: '#c0392b', roomType: 'standard', doubleLessons: false, core: true, groupMode: 'class' },
  { id: 'e', name: 'Englisch', short: 'E', color: '#2e8b57', roomType: 'standard', doubleLessons: false, core: true, groupMode: 'class' },
  { id: 'm', name: 'Mathematik', short: 'M', color: '#1f5fa8', roomType: 'standard', doubleLessons: false, core: true, groupMode: 'class' },
  { id: 'l', name: 'Latein', short: 'L', color: '#6c3483', roomType: 'standard', doubleLessons: false, core: true, groupMode: 'class' },
  { id: 'f', name: 'Französisch', short: 'F', color: '#8e44ad', roomType: 'standard', doubleLessons: false, core: true, groupMode: 'subgroup', family: '2. lebende Fremdsprache' },
  { id: 'it', name: 'Italienisch', short: 'It', color: '#a569bd', roomType: 'standard', doubleLessons: false, core: true, groupMode: 'subgroup', family: '2. lebende Fremdsprache' },
  { id: 'sp', name: 'Spanisch', short: 'Sp', color: '#bb8fce', roomType: 'standard', doubleLessons: false, core: true, groupMode: 'subgroup', family: '2. lebende Fremdsprache' },
  { id: 'gsp', name: 'Geschichte und Politische Bildung', short: 'GSP', color: '#a04000', roomType: 'standard', doubleLessons: false, core: false, groupMode: 'class' },
  { id: 'gwb', name: 'Geografie und wirtschaftliche Bildung', short: 'GWB', color: '#117864', roomType: 'standard', doubleLessons: false, core: false, groupMode: 'class' },
  { id: 'bu', name: 'Biologie und Umweltbildung', short: 'BU', color: '#229954', roomType: 'biologie', doubleLessons: false, core: false, groupMode: 'class' },
  { id: 'ch', name: 'Chemie', short: 'CH', color: '#d68910', roomType: 'chemie', doubleLessons: true, core: false, groupMode: 'class' },
  { id: 'ph', name: 'Physik', short: 'PH', color: '#2874a6', roomType: 'physik', doubleLessons: true, core: false, groupMode: 'class' },
  { id: 'dgb', name: 'Digitale Grundbildung', short: 'DGB', color: '#34495e', roomType: 'informatik', doubleLessons: false, core: false, groupMode: 'class' },
  { id: 'inf', name: 'Informatik', short: 'INF', color: '#566573', roomType: 'informatik', doubleLessons: true, core: false, groupMode: 'class' },
  { id: 'me', name: 'Musik', short: 'ME', color: '#b03a6e', roomType: 'musik', doubleLessons: false, core: false, groupMode: 'class' },
  { id: 'kg', name: 'Kunst und Gestaltung', short: 'KG', color: '#d35400', roomType: 'kunst', doubleLessons: true, core: false, groupMode: 'class' },
  { id: 'td', name: 'Technik und Design', short: 'TD', color: '#935116', roomType: 'werkraum', doubleLessons: true, core: false, groupMode: 'class' },
  { id: 'bsp', name: 'Bewegung und Sport', short: 'BSP', color: '#1abc9c', roomType: 'sport', doubleLessons: true, core: false, groupMode: 'subgroup' },
  { id: 'pp', name: 'Psychologie und Philosophie', short: 'PP', color: '#7b7d7d', roomType: 'standard', doubleLessons: false, core: false, groupMode: 'class' },
  { id: 'sl', name: 'Soziales Lernen', short: 'SL', color: '#95a5a6', roomType: 'standard', doubleLessons: false, core: false, groupMode: 'class' },
  { id: 'wpg_inf', name: 'WPG Informatik', short: 'wInf', color: '#5d6d7e', roomType: 'informatik', doubleLessons: true, core: false, groupMode: 'subgroup', family: 'Wahlpflichtgegenstand' },
  { id: 'wpg_pp', name: 'WPG Psychologie', short: 'wPP', color: '#839192', roomType: 'standard', doubleLessons: true, core: false, groupMode: 'subgroup', family: 'Wahlpflichtgegenstand' },
  { id: 'wpg_bu', name: 'WPG Biologie', short: 'wBU', color: '#52be80', roomType: 'biologie', doubleLessons: true, core: false, groupMode: 'subgroup', family: 'Wahlpflichtgegenstand' },
  { id: 'wpg_gsp', name: 'WPG Geschichte', short: 'wGSP', color: '#ca6f1e', roomType: 'standard', doubleLessons: true, core: false, groupMode: 'subgroup', family: 'Wahlpflichtgegenstand' },
];

// ---------- Stundentafel je Jahrgang (Jg 5 = 1. Klasse … Jg 12 = 8. Klasse) ----------
const CURRICULA: Curriculum[] = [
  { grade: 5, hours: { rk: 2, re: 2, ri: 2, d: 4, e: 4, m: 4, gwb: 2, bu: 2, dgb: 1, me: 2, kg: 2, td: 2, bsp: 4, sl: 1 } }, // 30
  { grade: 6, hours: { rk: 2, re: 2, ri: 2, d: 4, e: 4, m: 4, gsp: 2, gwb: 1, bu: 2, ph: 1, dgb: 1, me: 2, kg: 2, td: 2, bsp: 4 } }, // 31
  { grade: 7, hours: { rk: 2, re: 2, ri: 2, d: 4, e: 3, l: 4, m: 3, gsp: 2, gwb: 2, bu: 1, ph: 2, dgb: 1, me: 2, kg: 2, bsp: 3 } }, // 31
  { grade: 8, hours: { rk: 2, re: 2, ri: 2, d: 4, e: 3, l: 3, m: 3, gsp: 2, gwb: 2, bu: 2, ch: 2, ph: 2, dgb: 1, me: 1, kg: 2, bsp: 3 } }, // 32
  { grade: 9, hours: { rk: 2, re: 2, ri: 2, eth: 2, d: 3, e: 3, l: 3, f: 3, it: 3, sp: 3, m: 3, gsp: 1, gwb: 2, bu: 2, ph: 2, me: 2, kg: 2, bsp: 3 } }, // 31
  { grade: 10, hours: { rk: 2, re: 2, ri: 2, eth: 2, d: 3, e: 3, l: 3, f: 3, it: 3, sp: 3, m: 3, gsp: 2, gwb: 1, bu: 2, ph: 2, me: 1, kg: 1, bsp: 2, wpg_inf: 2, wpg_pp: 2, wpg_bu: 2, wpg_gsp: 2 } }, // 30
  { grade: 11, hours: { rk: 2, re: 2, ri: 2, eth: 2, d: 3, e: 3, l: 3, f: 3, it: 3, sp: 3, m: 3, gsp: 2, gwb: 1, bu: 1, ch: 2, ph: 2, pp: 2, me: 2, kg: 2, bsp: 2, wpg_inf: 2, wpg_pp: 2, wpg_bu: 2, wpg_gsp: 2 } }, // 33 (ME oder KG)
  { grade: 12, hours: { rk: 2, re: 2, ri: 2, eth: 2, d: 3, e: 3, l: 3, f: 3, it: 3, sp: 3, m: 3, gsp: 2, gwb: 2, ch: 2, pp: 2, inf: 2, me: 2, kg: 2, bsp: 2, wpg_inf: 2, wpg_pp: 2, wpg_bu: 2, wpg_gsp: 2 } }, // 33 (ME oder KG)
];

// Typische Fächerkombinationen österreichischer AHS-Lehrkräfte
const COMBOS: [ID, ID][] = [
  ['d', 'gsp'], ['d', 'e'], ['d', 'pp'], ['e', 'f'], ['e', 'it'], ['e', 'sp'], ['e', 'gsp'], ['m', 'ph'], ['m', 'dgb'], ['m', 'inf'],
  ['bu', 'ch'], ['bu', 'gwb'], ['bu', 'wpg_bu'], ['gwb', 'gsp'], ['gwb', 'bsp'], ['bsp', 'e'], ['bsp', 'gsp'], ['bsp', 'bu'], ['me', 'd'], ['me', 'e'],
  ['kg', 'td'], ['td', 'bu'], ['l', 'd'], ['l', 'gsp'], ['rk', 'd'], ['re', 'e'], ['ri', 'gwb'], ['eth', 'pp'], ['pp', 'gsp'], ['pp', 'wpg_pp'],
  ['inf', 'wpg_inf'], ['dgb', 'wpg_inf'], ['gsp', 'wpg_gsp'], ['f', 'it'], ['sp', 'f'], ['ch', 'ph'], ['sl', 'd'], ['sl', 'bu'], ['kg', 'me'], ['ph', 'dgb'],
];

export function createExampleAhs(): SchoolData {
  const data = emptySchool();
  data.settings = {
    ...data.settings,
    schoolName: 'BG Musterstadt (AHS-Langform)',
    fullTimeDeputat: 22, // pädagogischer Dienst: 24 Wochenstunden, davon 22 Unterrichtsstunden
    yearStart: '2026-09-07', // Schulbeginn Wien/NÖ/Bgld 2026/27
    yearEnd: '2027-07-02',
    lowerGradesUpTo: 8, // Unterstufe = 1.–4. Klasse (Jg 5–8): keine Hohlstunden
    maxDailyLower: 7,
    maxDailyUpper: 8,
    maxDailyTeacher: 7,
    corePeriodsUpTo: 4,
    partTimeThreshold: 0.6,
  };
  // 50-Minuten-Einheiten, Raster wie an Wiener AHS üblich
  data.grid = {
    days: [0, 1, 2, 3, 4],
    periods: [
      { index: 1, start: '08:00', end: '08:50' },
      { index: 2, start: '08:55', end: '09:45' },
      { index: 3, start: '10:00', end: '10:50' },
      { index: 4, start: '10:55', end: '11:45' },
      { index: 5, start: '11:55', end: '12:45' },
      { index: 6, start: '12:50', end: '13:40' },
      { index: 7, start: '14:10', end: '15:00' },
      { index: 8, start: '15:05', end: '15:55' },
      { index: 9, start: '16:00', end: '16:50' },
    ],
    breaksAfter: { 2: 'Große Pause (15 min)', 4: 'Pause (10 min)', 6: 'Mittagspause' },
    afternoonFrom: 7,
  };
  data.roomTypes = [
    { id: 'standard', label: 'Klassenraum' },
    { id: 'physik', label: 'Physiksaal' },
    { id: 'chemie', label: 'Chemiesaal' },
    { id: 'biologie', label: 'Biologiesaal' },
    { id: 'informatik', label: 'Informatikraum' },
    { id: 'musik', label: 'Musiksaal' },
    { id: 'kunst', label: 'Zeichensaal' },
    { id: 'werkraum', label: 'Werkraum' },
    { id: 'sport', label: 'Turnsaal' },
  ];
  data.attributeDefs = [
    { key: 'religion', label: 'Religionsbekenntnis', options: ['römisch-katholisch', 'evangelisch', 'islamisch', 'ohne Bekenntnis'], sensitive: true },
    { key: 'geschlecht', label: 'Geschlecht (Sportgruppen)', options: ['w', 'm'], sensitive: false },
    { key: 'lfs2', label: '2. lebende Fremdsprache (Oberstufe)', options: ['Französisch', 'Italienisch', 'Spanisch'], sensitive: false },
    { key: 'wpg', label: 'Wahlpflichtgegenstand (6.–8. Klasse)', options: ['Informatik', 'Psychologie', 'Biologie', 'Geschichte'], sensitive: false },
    { key: 'mekg', label: 'Musik oder Kunst (7./8. Klasse)', options: ['Musik', 'Kunst und Gestaltung'], sensitive: false },
    { key: 'foerderbedarf', label: 'Sonderpädagogischer Förderbedarf', options: ['nein', 'ja'], sensitive: true },
  ];
  data.subjects = SUBJECTS.map((s) => ({ ...s }));
  data.curricula = CURRICULA.map((c) => ({ grade: c.grade, hours: { ...c.hours } }));

  // ---------- Klassen: Unterstufe dreizügig (A/B/C), Oberstufe zweizügig (A/B) ----------
  const classes: BaseClass[] = [];
  for (let k = 1; k <= 8; k++) {
    const letters = k <= 4 ? ['A', 'B', 'C'] : ['A', 'B'];
    for (const l of letters) classes.push({ id: `c-${k}${l}`, name: `${k}${l}`, grade: k + 4 });
  }
  data.classes = classes;

  // ---------- Räume ----------
  const rooms: Room[] = [];
  classes.forEach((c, i) => {
    const floor = c.grade <= 8 ? 1 : 2;
    const r: Room = { id: `r-${c.name}`, name: `Klasse ${c.name} (${floor}${String((i % 12) + 1).padStart(2, '0')})`, capacity: 30, type: 'standard', building: floor === 1 ? 'Altbau' : 'Zubau', parallelCapacity: 1 };
    rooms.push(r);
    c.roomId = r.id;
  });
  rooms.push(
    ...['Gruppenraum 1', 'Gruppenraum 2', 'Gruppenraum 3', 'Gruppenraum 4', 'Gruppenraum 5', 'Gruppenraum 6', 'Gruppenraum 7', 'Gruppenraum 8'].map((n, i) => ({ id: `r-g${i + 1}`, name: n, capacity: i < 4 ? 30 : 20, type: 'standard', building: 'Zubau', parallelCapacity: 1 })),
    { id: 'r-ph1', name: 'Physiksaal 1', capacity: 32, type: 'physik', building: 'Altbau', parallelCapacity: 1 },
    { id: 'r-ph2', name: 'Physiksaal 2', capacity: 30, type: 'physik', building: 'Altbau', parallelCapacity: 1 },
    { id: 'r-ch1', name: 'Chemiesaal', capacity: 30, type: 'chemie', building: 'Altbau', parallelCapacity: 1 },
    { id: 'r-bu1', name: 'Biologiesaal 1', capacity: 32, type: 'biologie', building: 'Altbau', parallelCapacity: 1 },
    { id: 'r-bu2', name: 'Biologiesaal 2', capacity: 30, type: 'biologie', building: 'Altbau', parallelCapacity: 1 },
    { id: 'r-inf1', name: 'Informatik 1', capacity: 30, type: 'informatik', building: 'Zubau', parallelCapacity: 1 },
    { id: 'r-inf2', name: 'Informatik 2', capacity: 30, type: 'informatik', building: 'Zubau', parallelCapacity: 1 },
    { id: 'r-me1', name: 'Musiksaal 1', capacity: 32, type: 'musik', building: 'Altbau', parallelCapacity: 1 },
    { id: 'r-me2', name: 'Musiksaal 2', capacity: 30, type: 'musik', building: 'Altbau', parallelCapacity: 1 },
    { id: 'r-kg1', name: 'Zeichensaal 1', capacity: 32, type: 'kunst', building: 'Zubau', parallelCapacity: 1 },
    { id: 'r-kg2', name: 'Zeichensaal 2', capacity: 30, type: 'kunst', building: 'Zubau', parallelCapacity: 1 },
    { id: 'r-td1', name: 'Werkraum 1', capacity: 30, type: 'werkraum', building: 'Zubau', parallelCapacity: 1 },
    { id: 'r-td2', name: 'Werkraum 2', capacity: 30, type: 'werkraum', building: 'Zubau', parallelCapacity: 1 },
    { id: 'r-ts1', name: 'Turnsaal 1', capacity: 40, type: 'sport', building: 'Turnhalle', parallelCapacity: 1 },
    { id: 'r-ts2', name: 'Turnsaal 2', capacity: 40, type: 'sport', building: 'Turnhalle', parallelCapacity: 1 },
    { id: 'r-ts3', name: 'Turnsaal 3', capacity: 40, type: 'sport', building: 'Turnhalle', parallelCapacity: 1 },
    { id: 'r-gym', name: 'Gymnastikraum', capacity: 30, type: 'sport', building: 'Turnhalle', parallelCapacity: 1 },
  );
  data.rooms = rooms;

  // ---------- Schüler ----------
  const students: Student[] = [];
  let sn = 1;
  for (const c of classes) {
    const n = c.grade <= 8 ? 25 + Math.floor(rand() * 4) : 22 + Math.floor(rand() * 5);
    for (let i = 0; i < n; i++) {
      const geschlecht = chance(0.5) ? 'w' : 'm';
      const r = rand();
      const religion = r < 0.52 ? 'römisch-katholisch' : r < 0.62 ? 'evangelisch' : r < 0.82 ? 'islamisch' : 'ohne Bekenntnis';
      const attributes: Record<string, string> = { religion, geschlecht, foerderbedarf: chance(0.04) ? 'ja' : 'nein' };
      if (c.grade >= 9) {
        const l = rand();
        attributes.lfs2 = l < 0.45 ? 'Französisch' : l < 0.75 ? 'Italienisch' : 'Spanisch';
      }
      if (c.grade >= 10) attributes.wpg = pick(['Informatik', 'Psychologie', 'Biologie', 'Geschichte']);
      if (c.grade >= 11) attributes.mekg = chance(0.5) ? 'Musik' : 'Kunst und Gestaltung';
      students.push({ id: `s-${String(sn++).padStart(4, '0')}`, firstName: geschlecht === 'w' ? pick(FIRST_W) : pick(FIRST_M), lastName: pick(LAST), classId: c.id, attributes });
    }
  }
  data.students = students;

  // ---------- Lerngruppen ----------
  const groups: TeachingGroup[] = generateClassGroups(data); // alle Fächer im Klassenverband
  const bands: ParallelBand[] = [];
  const byGrade = new Map<number, BaseClass[]>();
  for (const c of classes) byGrade.set(c.grade, [...(byGrade.get(c.grade) ?? []), c]);

  /** Teilgruppe anlegen, bei mehr als `max` Schülern in gleich große Teile splitten (alle in derselben Schiene). */
  const addSplit = (prefix: string, bandId: ID, subjectId: ID, label: string, members: ID[], hours: number, into: ID[], max = 30) => {
    if (members.length === 0) return;
    const parts = Math.max(1, Math.ceil(members.length / max));
    for (let k = 0; k < parts; k++) {
      const chunk = members.filter((_, i) => i % parts === k);
      const id = parts > 1 ? `${prefix}-${k + 1}` : prefix;
      groups.push({ id, name: parts > 1 ? `${label} ${String.fromCharCode(65 + k)}` : label, subjectId, teacherIds: [], weeklyHours: hours, studentIds: chunk, bandId });
      into.push(id);
    }
  };

  for (const [grade, cls] of byGrade) {
    const k = grade - 4; // Klassenstufe 1–8
    const cur = data.curricula.find((c) => c.grade === grade)!;
    const classIds = cls.map((c) => c.id);
    const inGrade = (s: Student) => classIds.includes(s.classId);

    // Religion / Ethik als Schiene je Jahrgang (Ethik nur Oberstufe; Unterstufe "ohne Bekenntnis" hat frei → Randstunde!)
    const relIds: ID[] = [];
    const relDefs: [ID, string, string][] = [['rk', 'römisch-katholisch', 'Religion rk'], ['re', 'evangelisch', 'Religion ev'], ['ri', 'islamisch', 'Religion isl']];
    for (const [sid, attr, label] of relDefs) {
      addSplit(`grp-rel-${k}-${sid}`, `band-rel-${k}`, sid, `${label} ${k}. Kl.`, students.filter((s) => inGrade(s) && s.attributes.religion === attr).map((s) => s.id), 2, relIds);
    }
    if (grade >= 9) addSplit(`grp-rel-${k}-eth`, `band-rel-${k}`, 'eth', `Ethik ${k}. Kl.`, students.filter((s) => inGrade(s) && s.attributes.religion === 'ohne Bekenntnis').map((s) => s.id), 2, relIds);
    bands.push({ id: `band-rel-${k}`, name: `Religion/Ethik ${k}. Klasse`, groupIds: relIds });

    // Bewegung und Sport: je Klasse nach Geschlecht geteilt, beide Gruppen gleichzeitig
    for (const c of cls) {
      const ids: ID[] = [];
      for (const [g, label] of [['w', 'Mädchen'], ['m', 'Knaben']] as const) {
        const members = students.filter((s) => s.classId === c.id && s.attributes.geschlecht === g).map((s) => s.id);
        const id = `grp-bsp-${c.name}-${g}`;
        groups.push({ id, name: `${c.name} BSP ${label}`, subjectId: 'bsp', teacherIds: [], weeklyHours: cur.hours.bsp, studentIds: members, bandId: `band-bsp-${c.name}` });
        ids.push(id);
      }
      bands.push({ id: `band-bsp-${c.name}`, name: `Sport ${c.name}`, groupIds: ids });
    }

    if (grade >= 9) {
      // 2. lebende Fremdsprache als Schiene über A + B
      const lfsIds: ID[] = [];
      for (const [sid, attr] of [['f', 'Französisch'], ['it', 'Italienisch'], ['sp', 'Spanisch']] as const) {
        addSplit(`grp-lfs-${k}-${sid}`, `band-lfs-${k}`, sid, `${attr} ${k}. Kl.`, students.filter((s) => inGrade(s) && s.attributes.lfs2 === attr).map((s) => s.id), cur.hours[sid] ?? 3, lfsIds, 24);
      }
      bands.push({ id: `band-lfs-${k}`, name: `2. Fremdsprache ${k}. Klasse`, groupIds: lfsIds });
    }
    if (grade >= 10) {
      // Wahlpflichtgegenstände
      const wpgIds: ID[] = [];
      for (const [sid, attr] of [['wpg_inf', 'Informatik'], ['wpg_pp', 'Psychologie'], ['wpg_bu', 'Biologie'], ['wpg_gsp', 'Geschichte']] as const) {
        addSplit(`grp-wpg-${k}-${sid}`, `band-wpg-${k}`, sid, `WPG ${attr} ${k}. Kl.`, students.filter((s) => inGrade(s) && s.attributes.wpg === attr).map((s) => s.id), 2, wpgIds, 24);
      }
      bands.push({ id: `band-wpg-${k}`, name: `Wahlpflicht ${k}. Klasse`, groupIds: wpgIds });
    }
    if (grade >= 11) {
      // Musik oder Kunst und Gestaltung (alternativer Pflichtgegenstand) – ersetzt die Klassenkurse
      for (const c of cls) {
        const idx = groups.findIndex((g) => g.classId === c.id && (g.subjectId === 'me' || g.subjectId === 'kg'));
        while (true) {
          const i = groups.findIndex((g) => g.classId === c.id && (g.subjectId === 'me' || g.subjectId === 'kg'));
          if (i < 0) break;
          groups.splice(i, 1);
        }
        void idx;
      }
      const mkIds: ID[] = [];
      addSplit(`grp-mekg-${k}-me`, `band-mekg-${k}`, 'me', `Musik ${k}. Kl.`, students.filter((s) => inGrade(s) && s.attributes.mekg === 'Musik').map((s) => s.id), 2, mkIds, 30);
      addSplit(`grp-mekg-${k}-kg`, `band-mekg-${k}`, 'kg', `Kunst und Gestaltung ${k}. Kl.`, students.filter((s) => inGrade(s) && s.attributes.mekg === 'Kunst und Gestaltung').map((s) => s.id), 2, mkIds, 30);
      bands.push({ id: `band-mekg-${k}`, name: `Musik/Kunst ${k}. Klasse`, groupIds: mkIds });
    }
  }
  data.bands = bands;

  // ---------- Lehrkräfte: Pool passend zum Bedarf ----------
  const demand = new Map<ID, number>();
  for (const g of groups) demand.set(g.subjectId, (demand.get(g.subjectId) ?? 0) + g.weeklyHours);
  const teachers: Teacher[] = [];
  const usedShorts = new Set<string>();
  let tn = 1;
  const mkTeacher = (subjects: ID[], partTime: boolean): Teacher => {
    const last = pick(LAST);
    const female = chance(0.62); // AHS-Lehrkörper ist mehrheitlich weiblich
    const first = female ? pick(FIRST_W) : pick(FIRST_M);
    let short = last.slice(0, 3).toUpperCase();
    let n = 2;
    while (usedShorts.has(short)) short = `${last.slice(0, 2).toUpperCase()}${n++}`;
    usedShorts.add(short);
    const deputat = partTime ? 11 + Math.floor(rand() * 6) : 20 + Math.floor(rand() * 3);
    const availability: Record<string, 'preferred_free' | 'blocked'> = {};
    if (partTime) {
      const freeDay = Math.floor(rand() * 5);
      for (let p = 1; p <= 9; p++) availability[slotKey(freeDay, p)] = 'blocked';
    }
    if (chance(0.2)) {
      const d = Math.floor(rand() * 5);
      availability[slotKey(d, 1)] = 'blocked'; // Pendler
    }
    if (chance(0.45)) {
      const d = Math.floor(rand() * 5);
      for (let p = 7; p <= 9; p++) availability[slotKey(d, p)] = availability[slotKey(d, p)] ?? 'preferred_free';
    }
    return { id: `t-${String(tn++).padStart(2, '0')}`, name: `${first} ${last}`, short, deputat, subjectIds: subjects, availability };
  };
  const remaining = new Map(demand);
  let guard = 0;
  while (guard++ < 300) {
    const [sid, need] = [...remaining.entries()].sort((a, b) => b[1] - a[1])[0];
    if (need <= 0) break;
    const combos = COMBOS.filter((c) => c.includes(sid));
    const combo = combos.sort((a, b) => (remaining.get(b.find((x) => x !== sid)!) ?? 0) - (remaining.get(a.find((x) => x !== sid)!) ?? 0))[0] ?? [sid, 'd'];
    const subjects = combo[0] === sid ? [...combo] : [combo[1], combo[0]];
    const t = mkTeacher(subjects, chance(0.35)); // Teilzeitquote an AHS ~ ein Drittel
    teachers.push(t);
    const toPrimary = Math.min(remaining.get(sid) ?? 0, Math.ceil(t.deputat * 0.65));
    remaining.set(sid, (remaining.get(sid) ?? 0) - toPrimary);
    remaining.set(subjects[1], (remaining.get(subjects[1]) ?? 0) - (t.deputat - toPrimary));
  }

  // Zwei Sonderfälle aus der Praxis
  const pfarrer = mkTeacher(['rk'], true);
  pfarrer.name = 'Pfarrer Georg Leitgeb';
  pfarrer.deputat = 8;
  pfarrer.note = 'Nebenamt – nur Dienstag und Donnerstag im Haus';
  pfarrer.availability = {};
  for (const d of [0, 2, 4]) for (let p = 1; p <= 9; p++) pfarrer.availability[slotKey(d, p)] = 'blocked';
  teachers.push(pfarrer);
  const abgeordnet = mkTeacher(['m', 'ph'], false);
  abgeordnet.note = 'Abordnung an die Bildungsdirektion: Montag und Freitag ab 12:00 nicht verfügbar';
  for (const d of [0, 4]) for (let p = 5; p <= 9; p++) abgeordnet.availability[slotKey(d, p)] = 'blocked';
  teachers.push(abgeordnet);

  data.teachers = teachers;
  data.groups = groups;

  // Zuweisung – fehlende Lehrkräfte nachlegen, bis jede Gruppe besetzt ist
  let assigned = autoAssignTeachers(data, groups);
  for (let round = 0; round < 30; round++) {
    const open = assigned.filter((g) => g.teacherIds.length === 0);
    if (!open.length) break;
    const sid = open[0].subjectId;
    const combo = COMBOS.find((c) => c[0] === sid) ?? COMBOS.find((c) => c[1] === sid) ?? [sid, 'd'];
    teachers.push(mkTeacher(combo[0] === sid ? [...combo] : [combo[1], combo[0]], false));
    data.teachers = teachers;
    data.groups = assigned;
    assigned = autoAssignTeachers(data, assigned);
  }
  data.groups = assigned;

  // Klassenvorstand = Lehrkraft der Deutsch- oder Mathematik-Gruppe
  for (const c of classes) {
    const g = assigned.find((x) => x.classId === c.id && x.subjectId === 'd') ?? assigned.find((x) => x.classId === c.id && x.subjectId === 'm');
    c.teacherId = g?.teacherIds[0];
  }

  data.scenarios = [{ id: 'sc-1', name: 'Entwurf 2026/27', createdAt: new Date('2026-08-24T09:00:00').toISOString(), placements: [] }];
  data.activeScenarioId = 'sc-1';
  return data;
}

const data = createExampleAhs();
const dir = new URL('../beispieldaten/', import.meta.url);
mkdirSync(dir, { recursive: true });
writeFileSync(new URL('bg-musterstadt.json', dir), JSON.stringify(data, null, 1));
writeFileSync(new URL('schueler.csv', dir), studentsToCsv(data));
writeFileSync(new URL('lehrkraefte.csv', dir), teachersToCsv(data));
console.log(`Klassen ${data.classes.length}, Schüler ${data.students.length}, Lehrkräfte ${data.teachers.length}, Räume ${data.rooms.length}, Lerngruppen ${data.groups.length}, Schienen ${data.bands.length}`);
console.log(`Soll-Stunden gesamt: ${data.groups.reduce((a, g) => a + g.weeklyHours, 0)}; Deputat gesamt: ${data.teachers.reduce((a, t) => a + t.deputat, 0)}`);
