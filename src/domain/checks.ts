// Strukturelle Prüfungen der Stammdaten (unabhängig von Platzierungen):
// Stundentafel-Abgleich (FR-A4), Schienen-Vollständigkeit (FR-B4),
// Lehrer-Deputat & Lehrbefähigung, Gruppen ohne Lehrkraft/Mitglieder.

import type { ID, SchoolData, Student, TeachingGroup } from './types';
import type { PlanModel } from './model';
import { teacherAssignedHours } from './model';
import { isSummary, restCount, staleCounts } from './headcount';

export interface CurriculumLine {
  /** Fach oder – bei Alternativfächern – die Familie (z. B. "Religion / Ethik") */
  subjectId: ID;
  label: string;
  required: number;
  actual: number;
}
export interface CurriculumCheck {
  classId: ID;
  lines: CurriculumLine[];
  missing: CurriculumLine[];
  extra: CurriculumLine[];
  noCurriculum: boolean;
}

export function checkCurriculum(model: PlanModel): CurriculumCheck[] {
  const out: CurriculumCheck[] = [];
  for (const cls of model.data.classes) {
    const cur = model.data.curricula.find((c) => c.grade === cls.grade);
    const lines: CurriculumLine[] = [];
    const actual = new Map<ID, number>();
    for (const g of model.data.groups) {
      if (g.classId === cls.id) actual.set(g.subjectId, (actual.get(g.subjectId) ?? 0) + g.weeklyHours);
    }
    // Teilgruppen: ein Schüler besucht eine Gruppe des Fachs → Maximum zählt
    for (const g of model.data.groups) {
      if (g.classId) continue;
      if (!(model.groupClasses.get(g.id) ?? []).includes(cls.id)) continue;
      actual.set(g.subjectId, Math.max(actual.get(g.subjectId) ?? 0, g.weeklyHours));
    }
    const subjects = new Set<ID>([...Object.keys(cur?.hours ?? {}), ...actual.keys()]);
    const familyLines = new Map<string, CurriculumLine>();
    for (const sid of subjects) {
      const subject = model.subjectById.get(sid);
      if (!subject) continue;
      const required = cur?.hours[sid] ?? 0;
      const act = actual.get(sid) ?? 0;
      if (subject.family) {
        // Alternativfächer: Soll = Maximum der Familie, Ist = Maximum (ein Schüler besucht genau eines)
        const line = familyLines.get(subject.family) ?? { subjectId: `family:${subject.family}`, label: subject.family, required: 0, actual: 0 };
        line.required = Math.max(line.required, required);
        line.actual = Math.max(line.actual, act);
        familyLines.set(subject.family, line);
      } else {
        lines.push({ subjectId: sid, label: subject.name, required, actual: act });
      }
    }
    lines.push(...familyLines.values());
    lines.sort((a, b) => a.label.localeCompare(b.label));
    out.push({
      classId: cls.id,
      lines,
      missing: lines.filter((l) => l.actual < l.required),
      extra: lines.filter((l) => l.actual > l.required),
      noCurriculum: !cur,
    });
  }
  return out;
}

export interface BandCheck {
  bandId: ID;
  classIds: ID[];
  hoursMismatch: boolean;
  /** Schüler ohne Gruppe; bei Sammelangaben nur die Anzahl (students leer) */
  unassigned: { classId: ID; count: number; students: Student[] }[];
  /** Sammelangaben: mehr Plätze vergeben, als die Klasse Schüler hat */
  over: { classId: ID; count: number }[];
  double: { student: Student; groupIds: ID[] }[];
}

export function checkBands(model: PlanModel): BandCheck[] {
  return model.data.bands.map((band) => {
    const groups = band.groupIds.map((g) => model.groupById.get(g)).filter((g): g is TeachingGroup => !!g);
    const hours = new Set(groups.map((g) => g.weeklyHours));
    const classIds = new Set<ID>();
    const membership = new Map<ID, ID[]>();
    for (const g of groups) {
      if (g.classId) classIds.add(g.classId);
      for (const sid of g.studentIds) {
        const s = model.studentById.get(sid);
        if (!s) continue;
        classIds.add(s.classId);
        membership.set(sid, [...(membership.get(sid) ?? []), g.id]);
      }
    }
    const unassigned: BandCheck['unassigned'] = [];
    const over: BandCheck['over'] = [];
    for (const g of groups) if (!g.classId) for (const [cid, n] of Object.entries(g.classCounts ?? {})) if (n > 0 && isSummary(model.classById.get(cid))) classIds.add(cid);
    for (const cid of classIds) {
      const cls = model.classById.get(cid);
      if (isSummary(cls)) {
        if (groups.some((g) => g.classId === cid)) continue;
        const rest = cls.headcount.total - groups.reduce((n, g) => n + (g.classCounts?.[cid] ?? 0), 0);
        if (rest > 0) unassigned.push({ classId: cid, count: rest, students: [] });
        if (rest < 0) over.push({ classId: cid, count: -rest });
        continue;
      }
      const students = model.data.students.filter((s) => s.classId === cid);
      const covered = (s: Student) => membership.has(s.id) || groups.some((g) => g.classId === cid);
      const missing = students.filter((s) => !covered(s));
      if (missing.length) unassigned.push({ classId: cid, count: missing.length, students: missing });
    }
    const double: BandCheck['double'] = [];
    for (const [sid, gids] of membership) if (gids.length > 1) double.push({ student: model.studentById.get(sid)!, groupIds: gids });
    return { bandId: band.id, classIds: [...classIds], hoursMismatch: hours.size > 1, unassigned, over, double };
  });
}

export interface TeacherCheck {
  teacherId: ID;
  assigned: number;
  deputat: number;
  over: number;
  unqualified: TeachingGroup[];
}

export function checkTeachers(model: PlanModel): TeacherCheck[] {
  return model.data.teachers.map((t) => {
    const assigned = teacherAssignedHours(model, t.id);
    const unqualified = model.data.groups.filter((g) => g.teacherIds.includes(t.id) && !t.subjectIds.includes(g.subjectId));
    return { teacherId: t.id, assigned, deputat: t.deputat, over: Math.max(0, assigned - t.deputat), unqualified };
  });
}

export interface DataIssue {
  level: 'error' | 'warning';
  area: 'Klasse' | 'Stundentafel' | 'Schiene' | 'Lehrkraft' | 'Lerngruppe' | 'Raum';
  text: string;
  refId?: ID;
}

export function dataIssues(model: PlanModel): DataIssue[] {
  const issues: DataIssue[] = [];
  const d = model.data;
  for (const cls of d.classes) {
    if (!isSummary(cls)) continue;
    if (cls.headcount.total === 0) issues.push({ level: 'warning', area: 'Klasse', text: `Klasse ${cls.name}: Schülerzahl fehlt (Raumgrößen werden nicht geprüft)`, refId: cls.id });
    for (const a of d.attributeDefs) {
      const rest = restCount(d, cls, a.key);
      if (rest < 0) issues.push({ level: 'error', area: 'Klasse', text: `Klasse ${cls.name}: ${a.label} ergibt ${-rest} mehr als die ${cls.headcount.total} Schüler der Klasse`, refId: cls.id });
    }
  }
  for (const s of staleCounts(d)) {
    issues.push({ level: 'warning', area: 'Lerngruppe', text: `${s.groups.map((g) => g.name).join(' + ')}: ${s.assigned} aus Klasse ${model.classById.get(s.classId)?.name} eingeteilt, eingetragen sind jetzt ${s.expected} (${s.value}) – neu zuweisen`, refId: s.groups[0].id });
  }
  for (const c of checkCurriculum(model)) {
    const cls = model.classById.get(c.classId)!;
    if (c.noCurriculum) issues.push({ level: 'warning', area: 'Stundentafel', text: `Keine Stundentafel für Jahrgang ${cls.grade} (Klasse ${cls.name})`, refId: c.classId });
    for (const m of c.missing) issues.push({ level: 'error', area: 'Stundentafel', text: `Klasse ${cls.name}: ${m.label} – ${m.actual} von ${m.required} h zugewiesen`, refId: c.classId });
    for (const e of c.extra) issues.push({ level: 'warning', area: 'Stundentafel', text: `Klasse ${cls.name}: ${e.label} – ${e.actual} h statt ${e.required} h`, refId: c.classId });
  }
  for (const b of checkBands(model)) {
    const band = model.bandById.get(b.bandId)!;
    if (b.hoursMismatch) issues.push({ level: 'error', area: 'Schiene', text: `Schiene ${band.name}: Gruppen haben unterschiedliche Wochenstunden`, refId: b.bandId });
    for (const u of b.unassigned) issues.push({ level: 'warning', area: 'Schiene', text: `Schiene ${band.name}: ${u.count} Schüler der ${model.classById.get(u.classId)?.name} ohne Gruppe (ungeplante Freistunde)`, refId: b.bandId });
    for (const o of b.over) issues.push({ level: 'error', area: 'Schiene', text: `Schiene ${band.name}: ${o.count} Plätze mehr vergeben, als die ${model.classById.get(o.classId)?.name} Schüler hat`, refId: b.bandId });
    for (const dd of b.double) issues.push({ level: 'error', area: 'Schiene', text: `Schiene ${band.name}: ${dd.student.firstName} ${dd.student.lastName} ist in ${dd.groupIds.length} parallelen Gruppen`, refId: b.bandId });
    if (band.groupIds.length < 2) issues.push({ level: 'warning', area: 'Schiene', text: `Schiene ${band.name} hat weniger als zwei Gruppen`, refId: b.bandId });
  }
  for (const t of checkTeachers(model)) {
    const teacher = model.teacherById.get(t.teacherId)!;
    if (t.over > 0) issues.push({ level: 'error', area: 'Lehrkraft', text: `${teacher.name}: ${t.assigned} h zugewiesen, Deputat ${t.deputat} h (+${t.over})`, refId: t.teacherId });
    for (const g of t.unqualified) issues.push({ level: 'warning', area: 'Lehrkraft', text: `${teacher.name} unterrichtet ${g.name} ohne Lehrbefähigung für ${model.subjectById.get(g.subjectId)?.name}`, refId: t.teacherId });
  }
  for (const g of d.groups) {
    if (g.teacherIds.length === 0) issues.push({ level: 'error', area: 'Lerngruppe', text: `${g.name}: keine Lehrkraft zugewiesen`, refId: g.id });
    if (!g.classId && !model.groupSize.get(g.id)) issues.push({ level: 'warning', area: 'Lerngruppe', text: `${g.name}: Teilgruppe ohne Schüler`, refId: g.id });
    if (g.weeklyHours <= 0) issues.push({ level: 'warning', area: 'Lerngruppe', text: `${g.name}: 0 Wochenstunden`, refId: g.id });
    const s = model.subjectById.get(g.subjectId);
    if (s && !d.rooms.some((r) => r.type === s.roomType)) issues.push({ level: 'error', area: 'Raum', text: `${g.name}: kein Raum vom Typ „${d.roomTypes.find((t) => t.id === s.roomType)?.label ?? s.roomType}“ vorhanden`, refId: g.id });
  }
  return issues;
}

// ---------- FR-B1: Klassen-Kurse automatisch anlegen ----------

export function generateClassGroups(data: SchoolData): TeachingGroup[] {
  const out: TeachingGroup[] = [];
  const subjectById = new Map(data.subjects.map((s) => [s.id, s]));
  for (const cls of data.classes) {
    const cur = data.curricula.find((c) => c.grade === cls.grade);
    if (!cur) continue;
    for (const [sid, hours] of Object.entries(cur.hours)) {
      const subject = subjectById.get(sid);
      if (!subject || subject.groupMode !== 'class' || hours <= 0) continue;
      if (data.groups.some((g) => g.classId === cls.id && g.subjectId === sid)) continue;
      out.push({
        id: `grp-${cls.id}-${sid}`,
        name: `${cls.name} ${subject.short}`,
        subjectId: sid,
        teacherIds: [],
        weeklyHours: hours,
        classId: cls.id,
        studentIds: [],
      });
    }
  }
  return out;
}

/** Lehrkräfte mit Lehrbefähigung und freiem Deputat zuweisen (größte Restkapazität zuerst). */
export function autoAssignTeachers(data: SchoolData, groups: TeachingGroup[]): TeachingGroup[] {
  const load = new Map<ID, number>();
  for (const t of data.teachers) load.set(t.id, 0);
  for (const g of data.groups) for (const t of g.teacherIds) load.set(t, (load.get(t) ?? 0) + g.weeklyHours);
  const result = groups.map((g) => ({ ...g, teacherIds: [...g.teacherIds] }));
  // Klassenlehrkraft bevorzugt im eigenen Fach
  for (const g of result) {
    if (g.teacherIds.length) continue;
    const cls = data.classes.find((c) => c.id === g.classId);
    const candidates = data.teachers
      .filter((t) => t.subjectIds.includes(g.subjectId) && (load.get(t.id) ?? 0) + g.weeklyHours <= t.deputat)
      .sort((a, b) => {
        const pa = cls?.teacherId === a.id ? -1000 : 0;
        const pb = cls?.teacherId === b.id ? -1000 : 0;
        return pa - pb || (b.deputat - (load.get(b.id) ?? 0)) - (a.deputat - (load.get(a.id) ?? 0));
      });
    const pick = candidates[0];
    if (pick) {
      g.teacherIds = [pick.id];
      load.set(pick.id, (load.get(pick.id) ?? 0) + g.weeklyHours);
    }
  }
  return result;
}

/** FR-B2: Schüler nach Attributen klassenübergreifend filtern. */
export function filterStudents(data: SchoolData, classIds: ID[], attribute?: string, value?: string): Student[] {
  return data.students.filter((s) => {
    if (classIds.length && !classIds.includes(s.classId)) return false;
    if (attribute && value !== undefined && value !== '' && (s.attributes[attribute] ?? '') !== value) return false;
    return true;
  });
}
