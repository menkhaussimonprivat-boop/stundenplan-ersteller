import type { BaseClass, ID, ParallelBand, Room, SchoolData, SlotRef, Student, Subject, Teacher, TeachingGroup } from './types';
import { DAY_SHORT } from './types';
import { isSummary, possibleCombinations } from './headcount';
import { deriveUnits, type LessonUnit } from './units';

/**
 * Ein "Profil" ist ein virtueller Schüler: alle Schüler einer Stammklasse mit
 * exakt derselben Kombination von Teilgruppen (z. B. 7b + Reli ev + Französisch).
 * Schüler-Doppelbelegung (HC-02) und Hohlstunden (HC-07) werden pro Profil
 * geprüft – das ist exakt, aber um Größenordnungen schneller als pro Schüler.
 * Bei Klassen mit Sammelangabe steht ein Profil für eine mögliche Kombination.
 */
export interface Profile {
  idx: number;
  classId: ID;
  grade: number;
  groupSet: Set<ID>; // explizite Teilgruppen (Klassenverbands-Gruppen implizit)
  studentIds: ID[];
  studentCount: number; // 0, wenn bei Sammelangaben unbekannt
  /**
   * Zusätzliches Profil für Teilnehmer eines Wahlfachs: darf vor oder nach dem Wahlfach warten.
   * Der Pflichtunterricht derselben Schüler steckt außerdem im Profil ohne Wahlfach.
   */
  elective?: boolean;
  label: string;
}

export interface PlanModel {
  data: SchoolData;
  units: LessonUnit[];
  unitById: Map<string, LessonUnit>;
  profiles: Profile[];
  profilesByClass: Map<ID, Profile[]>;
  groupProfiles: Map<ID, number[]>;
  unitProfiles: Map<string, number[]>;
  unitTeachers: Map<string, ID[]>;
  unitClasses: Map<string, ID[]>;
  groupSize: Map<ID, number>;
  groupClasses: Map<ID, ID[]>;
  studentGroups: Map<ID, ID[]>;
  groupById: Map<ID, TeachingGroup>;
  subjectById: Map<ID, Subject>;
  teacherById: Map<ID, Teacher>;
  roomById: Map<ID, Room>;
  classById: Map<ID, BaseClass>;
  bandById: Map<ID, ParallelBand>;
  studentById: Map<ID, Student>;
  periodCount: number;
  days: number[];
  slots: SlotRef[];
  /** Einheiten, in denen eine Gruppe vorkommt */
  groupUnits: Map<ID, LessonUnit[]>;
}

export function buildModel(data: SchoolData): PlanModel {
  const groupById = new Map(data.groups.map((g) => [g.id, g]));
  const subjectById = new Map(data.subjects.map((s) => [s.id, s]));
  const teacherById = new Map(data.teachers.map((t) => [t.id, t]));
  const roomById = new Map(data.rooms.map((r) => [r.id, r]));
  const classById = new Map(data.classes.map((c) => [c.id, c]));
  const bandById = new Map(data.bands.map((b) => [b.id, b]));
  const studentById = new Map(data.students.map((s) => [s.id, s]));

  // Schüler → explizite Gruppen (Wahlfächer getrennt)
  const explicitByStudent = new Map<ID, ID[]>();
  const electivesByStudent = new Map<ID, ID[]>();
  for (const g of data.groups) {
    if (g.classId) continue;
    const target = g.elective ? electivesByStudent : explicitByStudent;
    for (const sid of g.studentIds) {
      let arr = target.get(sid);
      if (!arr) target.set(sid, (arr = []));
      arr.push(g.id);
    }
  }
  // Wahlfächer ohne Teilnehmerliste: Jeder aus den Klassen könnte dabei sein.
  const openElectives = (cls: BaseClass): ID[] =>
    data.groups.filter((g) => g.elective && (isSummary(cls) && g.classCounts?.[cls.id] ? true : !hasMembers(g) && g.elective.grades.includes(cls.grade))).map((g) => g.id);

  // Klassenverbands-Gruppen je Klasse
  const classGroups = new Map<ID, ID[]>();
  for (const g of data.groups) {
    if (!g.classId) continue;
    let arr = classGroups.get(g.classId);
    if (!arr) classGroups.set(g.classId, (arr = []));
    arr.push(g.id);
  }

  const studentsByClass = new Map<ID, Student[]>();
  for (const s of data.students) {
    let arr = studentsByClass.get(s.classId);
    if (!arr) studentsByClass.set(s.classId, (arr = []));
    arr.push(s);
  }

  // Profile bilden
  const profiles: Profile[] = [];
  const profilesByClass = new Map<ID, Profile[]>();
  for (const cls of data.classes) {
    const summary = isSummary(cls);
    const students = summary ? [] : (studentsByClass.get(cls.id) ?? []);
    const byKey = new Map<string, { groups: ID[]; students: ID[] }>();
    if (summary) for (const groups of possibleCombinations(data, cls)) byKey.set([...groups].sort().join('|'), { groups, students: [] });
    else if (students.length === 0) byKey.set('', { groups: [], students: [] });
    for (const s of students) {
      const groups = [...(explicitByStudent.get(s.id) ?? [])].sort();
      const key = groups.join('|');
      let entry = byKey.get(key);
      if (!entry) byKey.set(key, (entry = { groups, students: [] }));
      entry.students.push(s.id);
    }
    const list: Profile[] = [];
    for (const [, entry] of byKey) {
      const label =
        entry.groups.length === 0
          ? `${cls.name} (nur Klassenverband)`
          : `${cls.name} + ${entry.groups.map((g) => groupById.get(g)?.name ?? g).join(' + ')}`;
      const p: Profile = {
        idx: profiles.length,
        classId: cls.id,
        grade: cls.grade,
        groupSet: new Set(entry.groups),
        studentIds: entry.students,
        studentCount: summary && byKey.size === 1 ? cls.headcount.total : entry.students.length,
        label,
      };
      profiles.push(p);
      list.push(p);
    }
    // Wahlfächer: je Kombination ein eigenes Profil zusätzlich zum Pflichtunterricht
    const base = [...list];
    const addElective = (groups: ID[], electives: ID[]) => {
      const p: Profile = {
        idx: profiles.length,
        classId: cls.id,
        grade: cls.grade,
        groupSet: new Set([...groups, ...electives]),
        studentIds: [],
        studentCount: 0,
        elective: true,
        label: `${cls.name} + ${electives.map((g) => groupById.get(g)?.name ?? g).join(' + ')}`,
      };
      profiles.push(p);
      list.push(p);
    };
    for (const e of openElectives(cls)) for (const p of base) addElective([...p.groupSet], [e]);
    const named = new Map<string, () => void>();
    for (const s of students) {
      const electives = [...(electivesByStudent.get(s.id) ?? [])].sort();
      const groups = [...(explicitByStudent.get(s.id) ?? [])].sort();
      if (electives.length) named.set(`${groups.join('|')}#${electives.join('|')}`, () => addElective(groups, electives));
    }
    for (const add of named.values()) add();
    profilesByClass.set(cls.id, list);
  }

  // Gruppe → Profile
  const groupProfiles = new Map<ID, number[]>();
  const groupClasses = new Map<ID, ID[]>();
  const groupSize = new Map<ID, number>();
  for (const g of data.groups) {
    if (g.classId) {
      groupProfiles.set(g.id, (profilesByClass.get(g.classId) ?? []).map((p) => p.idx));
      groupClasses.set(g.id, classById.has(g.classId) ? [g.classId] : []);
      const cls = classById.get(g.classId);
      groupSize.set(g.id, isSummary(cls) ? cls.headcount.total : (studentsByClass.get(g.classId) ?? []).length);
    } else {
      const idxs: number[] = [];
      const classes = new Set<ID>();
      for (const p of profiles) {
        if (p.groupSet.has(g.id)) {
          idxs.push(p.idx);
          classes.add(p.classId);
        }
      }
      groupProfiles.set(g.id, idxs);
      groupClasses.set(g.id, [...classes]);
      const counted = Object.entries(g.classCounts ?? {}).reduce((n, [cid, c]) => n + (isSummary(classById.get(cid)) ? c : 0), 0);
      const members = g.studentIds.filter((id) => studentById.has(id)).length + counted;
      groupSize.set(g.id, g.elective && !hasMembers(g) ? g.elective.size : members);
    }
  }

  const units = deriveUnits(data);
  const unitById = new Map(units.map((u) => [u.id, u]));
  const unitProfiles = new Map<string, number[]>();
  const unitTeachers = new Map<string, ID[]>();
  const unitClasses = new Map<string, ID[]>();
  const groupUnits = new Map<ID, LessonUnit[]>();
  for (const u of units) {
    const pset = new Set<number>();
    const tset = new Set<ID>();
    const cset = new Set<ID>();
    for (const gid of u.groupIds) {
      (groupProfiles.get(gid) ?? []).forEach((p) => pset.add(p));
      const g = groupById.get(gid);
      g?.teacherIds.forEach((t) => teacherById.has(t) && tset.add(t));
      (groupClasses.get(gid) ?? []).forEach((c) => cset.add(c));
      let arr = groupUnits.get(gid);
      if (!arr) groupUnits.set(gid, (arr = []));
      arr.push(u);
    }
    unitProfiles.set(u.id, [...pset].sort((a, b) => a - b));
    unitTeachers.set(u.id, [...tset]);
    unitClasses.set(u.id, [...cset]);
  }

  const studentGroups = new Map<ID, ID[]>();
  for (const s of data.students) {
    studentGroups.set(s.id, [...(classGroups.get(s.classId) ?? []), ...(explicitByStudent.get(s.id) ?? []), ...(electivesByStudent.get(s.id) ?? [])]);
  }

  const periodCount = data.grid.periods.length;
  const slots: SlotRef[] = [];
  for (const day of data.grid.days) for (let p = 1; p <= periodCount; p++) slots.push({ day, period: p });

  return {
    data,
    units,
    unitById,
    profiles,
    profilesByClass,
    groupProfiles,
    unitProfiles,
    unitTeachers,
    unitClasses,
    groupSize,
    groupClasses,
    studentGroups,
    groupById,
    subjectById,
    teacherById,
    roomById,
    classById,
    bandById,
    studentById,
    periodCount,
    days: data.grid.days,
    slots,
    groupUnits,
  };
}

/** Sind einem Kurs Schüler oder Anzahlen je Klasse zugewiesen? */
export const hasMembers = (g: TeachingGroup): boolean => g.studentIds.length > 0 || Object.values(g.classCounts ?? {}).some((n) => n > 0);

/** Unter-/Mittelstufe ohne Hohlstunden (HC-07). Vor einem Wahlfach darf auch dort gewartet werden. */
export const isStrict = (model: PlanModel, profile: Profile): boolean => !profile.elective && profile.grade <= model.data.settings.lowerGradesUpTo;

// ---------- Beschriftungen ----------

export function unitLabel(model: PlanModel, unit: LessonUnit): string {
  if (unit.bandId) {
    const band = model.bandById.get(unit.bandId);
    return `Schiene ${band?.name ?? unit.bandId}`;
  }
  const g = model.groupById.get(unit.groupIds[0]);
  return g?.name ?? unit.id;
}

export function groupLabel(model: PlanModel, groupId: ID): string {
  return model.groupById.get(groupId)?.name ?? groupId;
}

export function subjectOfGroup(model: PlanModel, groupId: ID): Subject | undefined {
  const g = model.groupById.get(groupId);
  return g ? model.subjectById.get(g.subjectId) : undefined;
}

export function teacherShort(model: PlanModel, id: ID): string {
  return model.teacherById.get(id)?.short ?? '?';
}

export function slotLabel(day: number, period: number): string {
  return `${DAY_SHORT[day]} ${period}.`;
}

export function fmtSlot(day: number, period: number, length = 1): string {
  return length > 1 ? `${DAY_SHORT[day]} ${period}.–${period + length - 1}. Std.` : `${DAY_SHORT[day]} ${period}. Std.`;
}

/** Unterrichtsstunden einer Lehrkraft laut Gruppenzuweisung (Soll) */
export function teacherAssignedHours(model: PlanModel, teacherId: ID): number {
  let h = 0;
  for (const g of model.data.groups) if (g.teacherIds.includes(teacherId)) h += g.weeklyHours;
  return h;
}

export function isPartTime(model: PlanModel, teacher: Teacher): boolean {
  const full = model.data.settings.fullTimeDeputat || 1;
  return teacher.deputat / full < model.data.settings.partTimeThreshold;
}
