// Strukturelle Prüfungen der Stammdaten (unabhängig von Platzierungen):
// Stundentafel-Abgleich (FR-A4), Schienen-Vollständigkeit (FR-B4),
// Lehrer-Deputat & Lehrbefähigung, Gruppen ohne Lehrkraft/Mitglieder.

import type { BaseClass, Curriculum, ID, Room, SchoolData, Student, TeachingGroup } from './types';
import type { PlanModel } from './model';
import { teacherAssignedHours } from './model';
import { isSummary, laneKey, restCount, staleCounts } from './headcount';
import { classTracks, curriculumOf, gradeTracks, groupHasTrack, hoursFor, isMixed, planCourses, studentTrack, trackMissing, tracksWithout } from './tracks';
import { TRACK_KEY, slotKey } from './types';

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
  /** Der Jahrgang hat Zweige, für die Klasse ist noch keiner gewählt: zweigabhängige Fächer fehlen im Abgleich. */
  noTrack: boolean;
}

export function checkCurriculum(model: PlanModel): CurriculumCheck[] {
  return model.data.classes.map((cls) => {
    const cur = curriculumOf(model.data, cls.grade);
    const noTrack = trackMissing(model.data, cls);
    const own = classTracks(model.data, cls).map((t) => t.name);
    let lines: CurriculumLine[];
    if (own.length > 1) {
      // Gemischte Klasse: jeder Zweig für sich, gleiche Zeilen nur einmal
      const perTrack = own.map((t) => ({ track: t, lines: linesFor(model, cls, cur, t) }));
      const sig = (l?: CurriculumLine) => (l ? `${l.required}/${l.actual}` : '0/0');
      const ids = new Map(perTrack.flatMap((p) => p.lines.map((l) => [l.subjectId, l] as const)));
      lines = [...ids.values()].flatMap((first) => {
        const each = perTrack.map((p) => ({ track: p.track, line: p.lines.find((l) => l.subjectId === first.subjectId) }));
        if (new Set(each.map((e) => sig(e.line))).size === 1) return [first];
        return each.filter((e) => !!e.line).map((e) => ({ ...e.line!, label: `${e.line!.label} (${e.track})` }));
      });
    } else {
      lines = linesFor(model, cls, cur, own[0]);
      if (noTrack && cur) {
        const tracks = gradeTracks(model.data, cls.grade);
        lines = lines.filter((l) => tracks.every((t) => linesFor(model, cls, cur, t).find((x) => x.subjectId === l.subjectId)?.required === l.required));
      }
    }
    lines.sort((a, b) => a.label.localeCompare(b.label));
    return {
      classId: cls.id,
      lines,
      missing: lines.filter((l) => l.actual < l.required),
      extra: lines.filter((l) => l.actual > l.required),
      noCurriculum: !cur,
      noTrack,
    };
  });
}

/** Soll und Ist je Fach für die Schüler einer Klasse, bei gemischten Klassen für einen Zweig. Wahlfächer zählen nicht. */
function linesFor(model: PlanModel, cls: BaseClass, cur: Curriculum | undefined, track?: string): CurriculumLine[] {
  const actual = new Map<ID, number>();
  for (const g of model.data.groups) {
    if (g.classId === cls.id) actual.set(g.subjectId, (actual.get(g.subjectId) ?? 0) + g.weeklyHours);
  }
  // Teilgruppen: ein Schüler besucht eine Gruppe des Fachs → Maximum zählt
  for (const g of model.data.groups) {
    if (g.classId || g.elective) continue;
    if (!(model.groupClasses.get(g.id) ?? []).includes(cls.id)) continue;
    if (track !== undefined && cls.track === undefined && !groupHasTrack(model.data, g, cls, track)) continue;
    actual.set(g.subjectId, Math.max(actual.get(g.subjectId) ?? 0, g.weeklyHours));
  }
  const lines: CurriculumLine[] = [];
  const familyLines = new Map<string, CurriculumLine>();
  for (const sid of new Set<ID>([...Object.keys(cur?.hours ?? {}), ...Object.keys(cur?.trackHours?.[track ?? ''] ?? {}), ...actual.keys()])) {
    const subject = model.subjectById.get(sid);
    if (!subject) continue;
    const required = cur ? hoursFor(cur, sid, track) : 0;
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
  return [...lines, ...familyLines.values()];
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
    const lanes = new Map<string, TeachingGroup[]>();
    for (const g of groups) lanes.set(laneKey(g), [...(lanes.get(laneKey(g)) ?? []), g]);
    const hours = new Set([...lanes.values()].map((lane) => lane.reduce((n, g) => n + g.weeklyHours, 0)));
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
    // Wahlfächer sind freiwillig: niemand muss eine der Gruppen besuchen
    if (groups.length && groups.every((g) => g.elective)) classIds.clear();
    const unassigned: BandCheck['unassigned'] = [];
    const over: BandCheck['over'] = [];
    for (const g of groups) if (!g.classId) for (const [cid, n] of Object.entries(g.classCounts ?? {})) if (n > 0 && !g.elective && isSummary(model.classById.get(cid))) classIds.add(cid);
    const subjectIds = groups.map((g) => g.subjectId);
    for (const cid of classIds) {
      const cls = model.classById.get(cid);
      // Zweige ohne diese Fächer (z. B. ohne 2. Fremdsprache) brauchen hier keine Gruppe
      const free = cls ? tracksWithout(model.data, cls, subjectIds) : [];
      if (isSummary(cls)) {
        if (groups.some((g) => g.classId === cid)) continue;
        // Kurse eines Zweigs besuchen dieselben Schüler: einmal zählen
        const rest = cls.headcount.total - [...lanes.values()].reduce((n, lane) => n + Math.max(...lane.map((g) => g.classCounts?.[cid] ?? 0)), 0);
        const open = rest - free.reduce((n, t) => n + t.count, 0);
        if (open > 0) unassigned.push({ classId: cid, count: open, students: [] });
        if (rest < 0) over.push({ classId: cid, count: -rest });
        continue;
      }
      const students = model.data.students.filter((s) => s.classId === cid);
      const covered = (s: Student) => membership.has(s.id) || groups.some((g) => g.classId === cid);
      const missing = students.filter((s) => !covered(s) && !free.some((t) => t.name === studentTrack(s, cls)));
      if (missing.length) unassigned.push({ classId: cid, count: missing.length, students: missing });
    }
    const double: BandCheck['double'] = [];
    for (const [sid, gids] of membership) if (new Set(gids.map((id) => laneKey(model.groupById.get(id)!))).size > 1) double.push({ student: model.studentById.get(sid)!, groupIds: gids });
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

/** Gesperrte Stunden eines Raums im aktuellen Zeitraster */
export const blockedSlots = (model: PlanModel, room: Room): number => model.slots.filter((s) => room.availability?.[slotKey(s.day, s.period)] === 'blocked').length;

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
  for (const cls of d.classes) {
    if (trackMissing(d, cls)) issues.push({ level: 'error', area: 'Klasse', text: `Klasse ${cls.name}: Zweig fehlt (unter „Stundentafel“ eintragen)`, refId: cls.id });
    else if (isMixed(d, cls) && gradeTracks(d, cls.grade).length) {
      const rest = restCount(d, cls, TRACK_KEY);
      if (rest > 0) issues.push({ level: 'warning', area: 'Klasse', text: `Klasse ${cls.name}: ${rest} Schüler ohne Zweig`, refId: cls.id });
    }
  }
  const plan = planCourses(d);
  if (plan.changed.length + plan.removed.length)
    issues.push({ level: 'warning', area: 'Stundentafel', text: `${plan.changed.length + plan.removed.length} Kurse passen nicht mehr zu den Zweigen: unter „Stundentafel“ erneut „Anlegen“ wählen`, refId: [...plan.changed, ...plan.removed][0].id });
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
    if (b.hoursMismatch) issues.push({ level: 'warning', area: 'Schiene', text: `Schiene ${band.name}: unterschiedlich viele Wochenstunden. Wer weniger hat, hat in den übrigen Stunden frei`, refId: b.bandId });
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
    if (g.elective && !model.groupClasses.get(g.id)?.length) issues.push({ level: 'warning', area: 'Lerngruppe', text: `Wahlfach ${g.name}: kein Jahrgang gewählt`, refId: g.id });
    else if (g.elective && !model.groupSize.get(g.id)) issues.push({ level: 'warning', area: 'Lerngruppe', text: `Wahlfach ${g.name}: Teilnehmerzahl fehlt`, refId: g.id });
    else if (!g.classId && !model.groupSize.get(g.id)) issues.push({ level: 'warning', area: 'Lerngruppe', text: `${g.name}: Teilgruppe ohne Schüler`, refId: g.id });
    if (g.weeklyHours <= 0) issues.push({ level: 'warning', area: 'Lerngruppe', text: `${g.name}: 0 Wochenstunden`, refId: g.id });
    const s = model.subjectById.get(g.subjectId);
    if (s && !d.rooms.some((r) => r.type === s.roomType)) issues.push({ level: 'error', area: 'Raum', text: `${g.name}: kein Raum vom Typ „${d.roomTypes.find((t) => t.id === s.roomType)?.label ?? s.roomType}“ vorhanden`, refId: g.id });
  }
  // Raumtypen mit Sperrzeiten: reicht die verbleibende Zeit für alle Stunden?
  for (const type of d.roomTypes) {
    const rooms = d.rooms.filter((r) => r.type === type.id);
    if (!rooms.some((r) => blockedSlots(model, r))) continue;
    const available = rooms.reduce((n, r) => n + (model.slots.length - blockedSlots(model, r)) * r.parallelCapacity, 0);
    const needed = d.groups.reduce((n, g) => n + ((model.subjectById.get(g.subjectId)?.roomType ?? 'standard') === type.id ? g.weeklyHours : 0), 0);
    if (needed > available) issues.push({ level: 'error', area: 'Raum', text: `${type.label}: ${needed} h gebraucht, nach Abzug der Sperrzeiten nur ${available} h verfügbar`, refId: rooms[0].id });
  }
  return issues;
}

// ---------- FR-B1: Klassen-Kurse automatisch anlegen ----------

/** Fehlende Kurse laut Stundentafel, ohne Lehrkräfte. */
export const generateClassGroups = (data: SchoolData): TeachingGroup[] => planCourses(data).added;

/** Lehrkräfte mit Lehrbefähigung und freiem Deputat zuweisen (größte Restkapazität zuerst). */
export function autoAssignTeachers(data: SchoolData, groups: TeachingGroup[]): TeachingGroup[] {
  const load = new Map<ID, number>();
  for (const t of data.teachers) load.set(t.id, 0);
  for (const g of data.groups) for (const t of g.teacherIds) load.set(t, (load.get(t) ?? 0) + g.weeklyHours);
  const result = groups.map((g) => ({ ...g, teacherIds: [...g.teacherIds] }));
  // Gleichzeitige Gruppen einer Schiene brauchen verschiedene Lehrkräfte
  const own = new Set(result.map((g) => g.id));
  const all = [...data.groups.filter((g) => !own.has(g.id)), ...result];
  const busyParallel = (g: TeachingGroup, teacherId: ID) => !!g.bandId && all.some((o) => o.bandId === g.bandId && laneKey(o) !== laneKey(g) && o.teacherIds.includes(teacherId));
  // Klassenlehrkraft bevorzugt im eigenen Fach
  for (const g of result) {
    if (g.teacherIds.length) continue;
    const cls = data.classes.find((c) => c.id === g.classId);
    const candidates = data.teachers
      .filter((t) => t.subjectIds.includes(g.subjectId) && (load.get(t.id) ?? 0) + g.weeklyHours <= t.deputat && !busyParallel(g, t.id))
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
    if (attribute && value !== undefined && value !== '') {
      const own = attribute === TRACK_KEY ? studentTrack(s, data.classes.find((c) => c.id === s.classId)) : s.attributes[attribute];
      if ((own ?? '') !== value) return false;
    }
    return true;
  });
}
