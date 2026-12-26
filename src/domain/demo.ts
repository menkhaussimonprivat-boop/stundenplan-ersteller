// Beispielschule "Gymnasium am Stadtpark" – deterministisch generiert, damit
// Demo-Plan und Tests reproduzierbar sind.

import type { BaseClass, Curriculum, ID, ParallelBand, Room, SchoolData, Student, Subject, Teacher, TeachingGroup } from './types';
import { emptySchool, slotKey } from './types';
import { autoAssignTeachers, generateClassGroups } from './checks';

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

const FIRST = ['Anna', 'Ben', 'Clara', 'David', 'Elif', 'Finn', 'Greta', 'Hannah', 'Ibrahim', 'Jonas', 'Katharina', 'Leon', 'Mia', 'Noah', 'Olivia', 'Paul', 'Rania', 'Samuel', 'Theresa', 'Umut', 'Valentin', 'Wiebke', 'Yusuf', 'Zoe', 'Amelie', 'Bastian', 'Charlotte', 'Daniel', 'Emilia', 'Felix', 'Giulia', 'Henry', 'Ida', 'Jakob', 'Lena', 'Matteo', 'Nele', 'Oskar', 'Pia', 'Rasmus', 'Sofia', 'Till', 'Viktoria', 'Lukas'];
const MALE = new Set(['Ben', 'David', 'Finn', 'Ibrahim', 'Jonas', 'Leon', 'Noah', 'Paul', 'Samuel', 'Umut', 'Valentin', 'Yusuf', 'Bastian', 'Daniel', 'Felix', 'Henry', 'Jakob', 'Matteo', 'Oskar', 'Rasmus', 'Till', 'Lukas']);
const LAST = ['Müller', 'Schmidt', 'Schneider', 'Fischer', 'Weber', 'Meyer', 'Wagner', 'Becker', 'Schulz', 'Hoffmann', 'Koch', 'Richter', 'Klein', 'Wolf', 'Schröder', 'Neumann', 'Braun', 'Zimmermann', 'Krüger', 'Hartmann', 'Lange', 'Werner', 'Krause', 'Lehmann', 'Köhler', 'Yilmaz', 'Öztürk', 'Nowak', 'Haas', 'Peters', 'Brandt', 'Vogel', 'Keller', 'Franke', 'Berger', 'Roth', 'Lorenz', 'Baumann', 'Engel', 'Horn', 'Sauer', 'Arnold', 'Pohl', 'Kaya'];

export const DEMO_SUBJECTS: Subject[] = [
  { id: 'de', name: 'Deutsch', short: 'D', color: '#c0392b', roomType: 'standard', doubleLessons: false, core: true, groupMode: 'class' },
  { id: 'ma', name: 'Mathematik', short: 'M', color: '#1f5fa8', roomType: 'standard', doubleLessons: false, core: true, groupMode: 'class' },
  { id: 'en', name: 'Englisch', short: 'E', color: '#2e8b57', roomType: 'standard', doubleLessons: false, core: true, groupMode: 'class' },
  { id: 'fr', name: 'Französisch', short: 'F', color: '#8e44ad', roomType: 'standard', doubleLessons: false, core: true, groupMode: 'subgroup', family: '2. Fremdsprache' },
  { id: 'la', name: 'Latein', short: 'L', color: '#6c3483', roomType: 'standard', doubleLessons: false, core: true, groupMode: 'subgroup', family: '2. Fremdsprache' },
  { id: 'ge', name: 'Geschichte', short: 'G', color: '#a04000', roomType: 'standard', doubleLessons: false, core: false, groupMode: 'class' },
  { id: 'ek', name: 'Erdkunde', short: 'Ek', color: '#117864', roomType: 'standard', doubleLessons: false, core: false, groupMode: 'class' },
  { id: 'pk', name: 'Politik', short: 'Pk', color: '#7b7d7d', roomType: 'standard', doubleLessons: false, core: false, groupMode: 'class' },
  { id: 'bi', name: 'Biologie', short: 'Bio', color: '#229954', roomType: 'biologie', doubleLessons: false, core: false, groupMode: 'class' },
  { id: 'ch', name: 'Chemie', short: 'Ch', color: '#d68910', roomType: 'chemie', doubleLessons: true, core: false, groupMode: 'class' },
  { id: 'ph', name: 'Physik', short: 'Ph', color: '#2874a6', roomType: 'physik', doubleLessons: true, core: false, groupMode: 'class' },
  { id: 'inf', name: 'Informatik', short: 'Inf', color: '#34495e', roomType: 'informatik', doubleLessons: false, core: false, groupMode: 'class' },
  { id: 'mu', name: 'Musik', short: 'Mu', color: '#b03a6e', roomType: 'musik', doubleLessons: false, core: false, groupMode: 'class' },
  { id: 'ku', name: 'Kunst', short: 'Ku', color: '#d35400', roomType: 'kunst', doubleLessons: true, core: false, groupMode: 'class' },
  { id: 'sp', name: 'Sport', short: 'Sp', color: '#1abc9c', roomType: 'sport', doubleLessons: true, core: false, groupMode: 'class' },
  { id: 'rk', name: 'Religion (kath.)', short: 'rk', color: '#9a7d0a', roomType: 'standard', doubleLessons: false, core: false, groupMode: 'subgroup', family: 'Religion / Ethik' },
  { id: 're', name: 'Religion (ev.)', short: 're', color: '#b7950b', roomType: 'standard', doubleLessons: false, core: false, groupMode: 'subgroup', family: 'Religion / Ethik' },
  { id: 'et', name: 'Ethik', short: 'Eth', color: '#7d6608', roomType: 'standard', doubleLessons: false, core: false, groupMode: 'subgroup', family: 'Religion / Ethik' },
];

export const DEMO_CURRICULA: Curriculum[] = [
  { grade: 5, hours: { de: 5, ma: 5, en: 5, ek: 2, bi: 2, mu: 2, ku: 2, sp: 3, pk: 1, rk: 2, re: 2, et: 2 } },
  { grade: 6, hours: { de: 4, ma: 4, en: 4, ge: 2, ek: 2, bi: 2, ph: 2, mu: 2, ku: 2, sp: 3, inf: 1, rk: 2, re: 2, et: 2 } },
  { grade: 7, hours: { de: 4, ma: 4, en: 3, fr: 4, la: 4, ge: 2, ek: 1, bi: 2, ph: 2, ch: 2, mu: 1, ku: 1, sp: 2, pk: 1, rk: 2, re: 2, et: 2 } },
  { grade: 8, hours: { de: 4, ma: 4, en: 3, fr: 4, la: 4, ge: 2, ek: 2, bi: 1, ph: 2, ch: 2, mu: 1, ku: 2, sp: 2, rk: 2, re: 2, et: 2 } },
  { grade: 9, hours: { de: 4, ma: 4, en: 3, fr: 3, la: 3, ge: 2, ek: 2, pk: 2, bi: 2, ph: 2, ch: 2, ku: 1, mu: 1, sp: 2, rk: 2, re: 2, et: 2 } },
  { grade: 10, hours: { de: 4, ma: 4, en: 3, fr: 3, la: 3, ge: 2, ek: 2, pk: 2, bi: 2, ph: 2, ch: 2, inf: 1, ku: 1, mu: 1, sp: 2, rk: 2, re: 2, et: 2 } },
];

const COMBOS: [ID, ID][] = [
  ['de', 'ge'], ['de', 'pk'], ['ma', 'ph'], ['ma', 'inf'], ['en', 'ge'], ['en', 'ek'], ['bi', 'ch'], ['bi', 'sp'], ['sp', 'ek'],
  ['mu', 'de'], ['ku', 'ge'], ['fr', 'en'], ['la', 'ge'], ['rk', 'de'], ['re', 'en'], ['et', 'pk'], ['ph', 'inf'], ['ch', 'ma'], ['ek', 'pk'],
  ['de', 'en'], ['ma', 'ek'], ['sp', 'ge'], ['fr', 'de'], ['la', 'de'],
];

export function createDemoSchool(): SchoolData {
  const rand = rng(20260907);
  const pick = <T,>(arr: T[]) => arr[Math.floor(rand() * arr.length)];
  const data = emptySchool();
  data.settings.schoolName = 'Gymnasium am Stadtpark';
  data.subjects = DEMO_SUBJECTS.map((s) => ({ ...s }));
  data.curricula = DEMO_CURRICULA.map((c) => ({ grade: c.grade, hours: { ...c.hours } }));

  // Klassen
  const classDefs: [number, string[]][] = [[5, ['a', 'b']], [6, ['a', 'b']], [7, ['a', 'b', 'c']], [8, ['a', 'b']], [9, ['a', 'b']], [10, ['a', 'b']]];
  const classes: BaseClass[] = [];
  for (const [grade, letters] of classDefs) for (const l of letters) classes.push({ id: `c-${grade}${l}`, name: `${grade}${l}`, grade });
  data.classes = classes;

  // Räume
  const rooms: Room[] = [];
  classes.forEach((c, i) => {
    const floor = 1 + Math.floor(i / 6);
    const r: Room = { id: `r-${c.name}`, name: `R${floor}${String((i % 6) + 1).padStart(2, '0')}`, capacity: 32, type: 'standard', building: 'Haupthaus', parallelCapacity: 1 };
    rooms.push(r);
    c.roomId = r.id;
  });
  rooms.push(
    { id: 'r-301', name: 'R301', capacity: 30, type: 'standard', building: 'Neubau', parallelCapacity: 1 },
    { id: 'r-302', name: 'R302', capacity: 30, type: 'standard', building: 'Neubau', parallelCapacity: 1 },
    { id: 'r-303', name: 'R303', capacity: 24, type: 'standard', building: 'Neubau', parallelCapacity: 1 },
    { id: 'r-304', name: 'R304', capacity: 24, type: 'standard', building: 'Neubau', parallelCapacity: 1 },
    { id: 'r-ch1', name: 'Chemie 1', capacity: 30, type: 'chemie', building: 'Neubau', parallelCapacity: 1 },
    { id: 'r-ch2', name: 'Chemie 2', capacity: 30, type: 'chemie', building: 'Neubau', parallelCapacity: 1 },
    { id: 'r-ph1', name: 'Physik 1', capacity: 32, type: 'physik', building: 'Neubau', parallelCapacity: 1 },
    { id: 'r-ph2', name: 'Physik 2', capacity: 30, type: 'physik', building: 'Neubau', parallelCapacity: 1 },
    { id: 'r-bio1', name: 'Biologie 1', capacity: 32, type: 'biologie', building: 'Neubau', parallelCapacity: 1 },
    { id: 'r-bio2', name: 'Biologie 2', capacity: 30, type: 'biologie', building: 'Neubau', parallelCapacity: 1 },
    { id: 'r-inf1', name: 'Informatik 1', capacity: 32, type: 'informatik', building: 'Haupthaus', parallelCapacity: 1 },
    { id: 'r-inf2', name: 'Informatik 2', capacity: 30, type: 'informatik', building: 'Haupthaus', parallelCapacity: 1 },
    { id: 'r-mu1', name: 'Musik 1', capacity: 32, type: 'musik', building: 'Haupthaus', parallelCapacity: 1 },
    { id: 'r-mu2', name: 'Musik 2', capacity: 30, type: 'musik', building: 'Haupthaus', parallelCapacity: 1 },
    { id: 'r-ku1', name: 'Kunst 1', capacity: 32, type: 'kunst', building: 'Haupthaus', parallelCapacity: 1 },
    { id: 'r-ku2', name: 'Kunst 2', capacity: 30, type: 'kunst', building: 'Haupthaus', parallelCapacity: 1 },
    { id: 'r-sp1', name: 'Dreifachhalle', capacity: 120, type: 'sport', building: 'Sportzentrum', parallelCapacity: 3 },
    { id: 'r-sp2', name: 'Gymnastikhalle', capacity: 32, type: 'sport', building: 'Sportzentrum', parallelCapacity: 1 },
  );
  data.rooms = rooms;

  // Schüler
  // Merkmale der Beispielschule (ohne „muslimisch“, dafür gibt es hier keinen eigenen Unterricht)
  data.attributeDefs = data.attributeDefs.map((a) => (a.key === 'religion' ? { ...a, options: ['katholisch', 'evangelisch', 'ethik'] } : a));
  const students: Student[] = [];
  let sn = 1;
  for (const c of classes) {
    const n = 24 + Math.floor(rand() * 5);
    for (let i = 0; i < n; i++) {
      const r = rand();
      const religion = r < 0.45 ? 'katholisch' : r < 0.75 ? 'evangelisch' : 'ethik';
      const attributes: Record<string, string> = { religion, foerderbedarf: rand() < 0.06 ? 'ja' : 'nein' };
      if (c.grade >= 7) attributes.wahlpflicht = rand() < 0.55 ? 'Französisch' : 'Latein';
      const firstName = pick(FIRST);
      attributes.geschlecht = MALE.has(firstName) ? 'männlich' : 'weiblich';
      students.push({ id: `s-${String(sn++).padStart(4, '0')}`, firstName, lastName: pick(LAST), classId: c.id, attributes });
    }
  }
  data.students = students;

  // Klassen-Kurse (FR-B1) + Teilgruppen/Schienen (FR-B2/B3)
  const groups: TeachingGroup[] = generateClassGroups(data);
  const bands: ParallelBand[] = [];
  const byGrade = new Map<number, BaseClass[]>();
  for (const c of classes) byGrade.set(c.grade, [...(byGrade.get(c.grade) ?? []), c]);
  for (const [grade, cls] of byGrade) {
    const cur = data.curricula.find((c) => c.grade === grade)!;
    const classIds = cls.map((c) => c.id);
    // Gruppen über 30 Schüler werden geteilt (Raumkapazität), bleiben aber in derselben Schiene.
    const addSplit = (prefix: string, bandId: ID, sid: ID, label: string, members: ID[], hours: number, into: ID[]) => {
      const parts = Math.max(1, Math.ceil(members.length / 30));
      for (let k = 0; k < parts; k++) {
        const chunk = members.filter((_, i) => i % parts === k);
        const id = parts > 1 ? `${prefix}-${k + 1}` : prefix;
        groups.push({ id, name: parts > 1 ? `${label} Jg${grade} ${String.fromCharCode(65 + k)}` : `${label} Jg${grade}`, subjectId: sid, teacherIds: [], weeklyHours: hours, studentIds: chunk, bandId });
        into.push(id);
      }
    };
    const relDefs: [ID, string, string][] = [['rk', 'katholisch', 'Reli kath'], ['re', 'evangelisch', 'Reli ev'], ['et', 'ethik', 'Ethik']];
    const relGroupIds: ID[] = [];
    for (const [sid, attr, label] of relDefs) {
      const members = students.filter((s) => classIds.includes(s.classId) && s.attributes.religion === attr).map((s) => s.id);
      addSplit(`grp-rel-${grade}-${sid}`, `band-rel-${grade}`, sid, label, members, cur.hours[sid] ?? 2, relGroupIds);
    }
    bands.push({ id: `band-rel-${grade}`, name: `Religion Jg${grade}`, groupIds: relGroupIds });
    if (grade >= 7) {
      const wpDefs: [ID, string, string][] = [['fr', 'Französisch', 'Französisch'], ['la', 'Latein', 'Latein']];
      const wpIds: ID[] = [];
      for (const [sid, attr, label] of wpDefs) {
        const members = students.filter((s) => classIds.includes(s.classId) && s.attributes.wahlpflicht === attr).map((s) => s.id);
        addSplit(`grp-wp-${grade}-${sid}`, `band-wp-${grade}`, sid, label, members, cur.hours[sid] ?? 3, wpIds);
      }
      bands.push({ id: `band-wp-${grade}`, name: `Wahlpflicht Jg${grade}`, groupIds: wpIds });
    }
  }
  data.bands = bands;

  // Lehrkräfte passend zum Bedarf erzeugen
  const demand = new Map<ID, number>();
  for (const g of groups) demand.set(g.subjectId, (demand.get(g.subjectId) ?? 0) + g.weeklyHours);
  const teachers: Teacher[] = [];
  const usedShorts = new Set<string>();
  let tn = 1;
  const mkTeacher = (subjects: ID[], partTime: boolean): Teacher => {
    const last = pick(LAST);
    const first = pick(FIRST);
    let short = last.slice(0, 3).toUpperCase();
    let k = 2;
    while (usedShorts.has(short)) short = `${last.slice(0, 2).toUpperCase()}${k++}`;
    usedShorts.add(short);
    const deputat = partTime ? 12 + Math.floor(rand() * 4) : 24 + Math.floor(rand() * 3);
    const availability: Record<string, 'preferred_free' | 'blocked'> = {};
    if (partTime) {
      const freeDay = Math.floor(rand() * 5);
      for (let p = 1; p <= 9; p++) availability[slotKey(freeDay, p)] = 'blocked';
    }
    if (rand() < 0.25) {
      const d = Math.floor(rand() * 5);
      availability[slotKey(d, 1)] = 'blocked';
    }
    if (rand() < 0.4) {
      const d = Math.floor(rand() * 5);
      for (let p = 7; p <= 9; p++) availability[slotKey(d, p)] = availability[slotKey(d, p)] ?? 'preferred_free';
    }
    return { id: `t-${String(tn++).padStart(2, '0')}`, name: `${first} ${last}`, short, deputat, subjectIds: subjects, availability };
  };
  const remaining = new Map(demand);
  let guard = 0;
  while (guard++ < 200) {
    const [sid, need] = [...remaining.entries()].sort((a, b) => b[1] - a[1])[0];
    if (need <= 0) break;
    const combos = COMBOS.filter((c) => c.includes(sid));
    const combo = combos.sort((a, b) => (remaining.get(b.find((x) => x !== sid)!) ?? 0) - (remaining.get(a.find((x) => x !== sid)!) ?? 0))[0] ?? [sid, pick(data.subjects).id];
    const subjects = combo[0] === sid ? combo : [combo[1], combo[0]];
    const t = mkTeacher(subjects, rand() < 0.3);
    teachers.push(t);
    const other = subjects[1];
    const toPrimary = Math.min(remaining.get(sid) ?? 0, Math.ceil(t.deputat * 0.65));
    remaining.set(sid, (remaining.get(sid) ?? 0) - toPrimary);
    remaining.set(other, (remaining.get(other) ?? 0) - (t.deputat - toPrimary));
  }
  data.teachers = teachers;
  data.groups = groups;

  // Zuweisung; fehlende Lehrkräfte nachlegen
  let assigned = autoAssignTeachers(data, groups);
  for (let round = 0; round < 10; round++) {
    const open = assigned.filter((g) => g.teacherIds.length === 0);
    if (!open.length) break;
    const sid = open[0].subjectId;
    const combo = COMBOS.find((c) => c[0] === sid) ?? COMBOS.find((c) => c[1] === sid) ?? [sid, 'de'];
    teachers.push(mkTeacher(combo[0] === sid ? combo : [combo[1], combo[0]], false));
    data.teachers = teachers;
    data.groups = assigned;
    assigned = autoAssignTeachers(data, assigned);
  }
  data.groups = assigned;

  // Klassenlehrkraft = Lehrkraft der Deutsch- oder Mathe-Gruppe
  for (const c of classes) {
    const g = assigned.find((x) => x.classId === c.id && x.subjectId === 'de') ?? assigned.find((x) => x.classId === c.id && x.subjectId === 'ma');
    c.teacherId = g?.teacherIds[0];
  }

  data.scenarios = [{ id: 'sc-1', name: 'Entwurf 1', createdAt: new Date('2026-08-20T09:00:00').toISOString(), placements: [] }];
  data.activeScenarioId = 'sc-1';
  return data;
}
