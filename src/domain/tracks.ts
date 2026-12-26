// Zweige (z. B. sprachlich / naturwissenschaftlich): Die Stundentafel eines Jahrgangs gilt
// für alle, je Zweig stehen nur die Abweichungen darin. Daraus entstehen die Kurse:
// Hat eine Klasse einen Zweig, sind es normale Klassenkurse. In gemischten Klassen bilden
// die Schüler eines Zweigs klassenübergreifend Gruppen, die in einer Schiene gleichzeitig laufen.

import type { BaseClass, Curriculum, ID, ParallelBand, SchoolData, Student, Subject, TeachingGroup } from './types';
import { TRACK_KEY } from './types';
import { classSize, isSummary, laneKey, renameOption, splitMembers, valueCount } from './headcount';

export const trackNames = (data: SchoolData): string[] => data.attributeDefs.find((a) => a.key === TRACK_KEY)?.options ?? [];

export const curriculumOf = (data: SchoolData, grade: number): Curriculum | undefined => data.curricula.find((c) => c.grade === grade);

/** Zweige, die es in einem Jahrgang gibt (in der Reihenfolge der Schule) */
export function gradeTracks(data: SchoolData, grade: number): string[] {
  const own = curriculumOf(data, grade)?.trackHours;
  return own ? trackNames(data).filter((t) => t in own) : [];
}

/** Wochenstunden eines Fachs für einen Zweig: eigener Wert oder der für alle. */
export const hoursFor = (cur: Curriculum, subjectId: ID, track = ''): number => cur.trackHours?.[track]?.[subjectId] ?? cur.hours[subjectId] ?? 0;

/** Weicht das Fach in mindestens einem Zweig des Jahrgangs von „alle“ ab? */
const dependsOnTrack = (cur: Curriculum, tracks: string[], subjectId: ID) => tracks.some((t) => hoursFor(cur, subjectId, t) !== hoursFor(cur, subjectId));

export const isMixed = (data: SchoolData, cls: BaseClass): boolean =>
  cls.track === undefined && (!!cls.mixedTracks || gradeTracks(data, cls.grade).some((t) => valueCount(data, cls, TRACK_KEY, t) > 0));

/** Zweige einer Klasse mit Schülerzahl. Leer = noch nicht gewählt (oder der Jahrgang hat keine Zweige). */
export function classTracks(data: SchoolData, cls: BaseClass): { name: string; count: number }[] {
  const tracks = gradeTracks(data, cls.grade);
  if (!tracks.length) return [];
  if (cls.track === '' || (cls.track !== undefined && tracks.includes(cls.track))) return [{ name: cls.track, count: classSize(data, cls) }];
  return tracks.map((name) => ({ name, count: valueCount(data, cls, TRACK_KEY, name) })).filter((t) => t.count > 0);
}

/** Der Jahrgang hat Zweige, für diese Klasse ist aber noch keiner eingetragen. */
export const trackMissing = (data: SchoolData, cls: BaseClass): boolean => gradeTracks(data, cls.grade).length > 0 && classTracks(data, cls).length === 0;

export const studentTrack = (student: Student, cls?: BaseClass): string | undefined => cls?.track ?? student.attributes[TRACK_KEY];

/** Zweige der Klasse, die keines dieser Fächer haben, während ein anderer Zweig des Jahrgangs sie hat (z. B. ohne 2. Fremdsprache). */
export function tracksWithout(data: SchoolData, cls: BaseClass, subjectIds: ID[]): { name: string; count: number }[] {
  const cur = curriculumOf(data, cls.grade);
  if (!cur || !gradeTracks(data, cls.grade).some((t) => subjectIds.some((id) => hoursFor(cur, id, t) > 0))) return [];
  return classTracks(data, cls).filter((t) => subjectIds.every((id) => hoursFor(cur, id, t.name) === 0));
}

/** Besucht jemand aus diesem Zweig der Klasse die Gruppe? */
export function groupHasTrack(data: SchoolData, g: TeachingGroup, cls: BaseClass, track: string): boolean {
  if (g.track) return g.track.name === track;
  if (isSummary(cls)) {
    if (g.countSource?.attribute === TRACK_KEY) return g.countSource.value === track;
    return !tracksWithout(data, cls, [g.subjectId]).some((t) => t.name === track);
  }
  const members = new Set(g.studentIds);
  return data.students.some((s) => s.classId === cls.id && members.has(s.id) && studentTrack(s, cls) === track);
}

// ---------- Kurse aus der Stundentafel ----------

export interface CoursePlan {
  /** Alle Gruppen und Schienen nach dem Anlegen */
  groups: TeachingGroup[];
  bands: ParallelBand[];
  added: TeachingGroup[];
  changed: TeachingGroup[];
  /** Kurse, die durch die Zweige überflüssig sind */
  removed: TeachingGroup[];
  /** Wie viele Kurse die Stundentafel insgesamt verlangt */
  total: number;
}

const autoBandId = (grade: number) => `band-zweig-${grade}`;

/**
 * Vergleicht die vorhandenen Kurse mit der Stundentafel. Fächer ohne Abweichung in den Zweigen
 * werden nur ergänzt; zweigabhängige Fächer werden auch angepasst oder entfernt.
 */
export function planCourses(data: SchoolData): CoursePlan {
  const subjectById = new Map(data.subjects.map((s) => [s.id, s]));
  const added: TeachingGroup[] = [];
  const changed = new Map<ID, TeachingGroup>();
  const removed = new Map<ID, TeachingGroup>();
  let total = 0;

  /** Teilgruppenfach, das in diesem Zweig alle haben (keine Alternative derselben Familie) */
  const takenByAll = (cur: Curriculum, s: Subject, track: string) => !s.family || !data.subjects.some((o) => o.id !== s.id && o.family === s.family && hoursFor(cur, o.id, track) > 0);
  const byClass = new Map<string, TeachingGroup[]>();
  for (const g of data.groups) {
    if (!g.classId) continue;
    const key = `${g.classId}|${g.subjectId}`;
    byClass.set(key, [...(byClass.get(key) ?? []), g]);
  }

  // Jahrgang → gemischte Klassen und Fächer, die dort nach Zweigen getrennt laufen
  const mixed = new Map<number, { cur: Curriculum; classes: { cls: BaseClass; tracks: string[] }[]; split: Set<ID> }>();
  for (const cls of data.classes) {
    const cur = curriculumOf(data, cls.grade);
    const tracks = cur ? classTracks(data, cls).map((t) => t.name) : [];
    if (!cur || tracks.length < 2) continue;
    let m = mixed.get(cls.grade);
    if (!m) mixed.set(cls.grade, (m = { cur, classes: [], split: new Set() }));
    m.classes.push({ cls, tracks });
    for (const s of data.subjects) if (new Set(tracks.map((t) => hoursFor(cur, s.id, t))).size > 1) m.split.add(s.id);
  }

  // Klassenkurse
  for (const cls of data.classes) {
    const cur = curriculumOf(data, cls.grade);
    if (!cur) continue;
    const grade = gradeTracks(data, cls.grade);
    const own = classTracks(data, cls);
    const split = own.length > 1 ? mixed.get(cls.grade)!.split : undefined;
    const ids = new Set([...Object.keys(cur.hours), ...grade.flatMap((t) => Object.keys(cur.trackHours![t]))]);
    for (const sid of ids) {
      const subject = subjectById.get(sid);
      if (!subject) continue;
      const depends = dependsOnTrack(cur, grade, sid);
      if (depends && !own.length) continue; // erst muss der Zweig der Klasse feststehen
      const track = own[0]?.name;
      // Wahl innerhalb des Zweigs (z. B. Latein oder Französisch): läuft über „Teilgruppen zuweisen“
      if (depends && subject.groupMode === 'subgroup' && own.some((t) => hoursFor(cur, sid, t.name) > 0 && !takenByAll(cur, subject, t.name))) continue;
      const asClass = !split?.has(sid) && (subject.groupMode === 'class' || depends);
      const hours = asClass ? hoursFor(cur, sid, track) : 0;
      const existing = byClass.get(`${cls.id}|${sid}`) ?? [];
      if (hours > 0) {
        total++;
        if (!existing.length) added.push({ id: `grp-${cls.id}-${sid}`, name: `${cls.name} ${subject.short}`, subjectId: sid, teacherIds: [], weeklyHours: hours, classId: cls.id, studentIds: [] });
        else if (depends && existing.length === 1 && existing[0].weeklyHours !== hours) changed.set(existing[0].id, { ...existing[0], weeklyHours: hours });
      } else if (depends) existing.forEach((g) => removed.set(g.id, g));
    }
  }

  // Zweigkurse gemischter Klassen
  const trackGroups = new Map(data.groups.filter((g) => g.track).map((g) => [`${g.track!.grade}|${laneKey(g)}|${g.subjectId}`, g]));
  const wanted = new Set<string>();
  for (const [grade, { cur, classes, split }] of mixed) {
    for (const track of gradeTracks(data, grade)) {
      const subjects = data.subjects.filter((s) => split.has(s.id) && hoursFor(cur, s.id, track) > 0 && (s.groupMode === 'class' || takenByAll(cur, s, track)));
      const studentIds: ID[] = [];
      const classCounts: Record<ID, number> = {};
      for (const { cls, tracks } of classes) {
        if (!tracks.includes(track)) continue;
        if (isSummary(cls)) classCounts[cls.id] = valueCount(data, cls, TRACK_KEY, track);
        else for (const s of data.students) if (s.classId === cls.id && s.attributes[TRACK_KEY] === track) studentIds.push(s.id);
      }
      const size = studentIds.length + Object.values(classCounts).reduce((n, c) => n + c, 0);
      if (!subjects.length || !size) continue;
      // Alle Kurse eines Zweigs in gleich viele Teile, damit jeder Teil als feste Gruppe zusammenbleibt
      const seats = Math.min(...subjects.map((s) => Math.max(0, ...data.rooms.filter((r) => r.type === s.roomType).map((r) => r.capacity)) || Infinity));
      const parts = splitMembers(studentIds, classCounts, Math.ceil(size / seats));
      parts.forEach((members, part) => {
        for (const subject of subjects) {
          const key = `${grade}|${track}|${part}|${subject.id}`;
          wanted.add(key);
          total++;
          const weeklyHours = hoursFor(cur, subject.id, track);
          const g = trackGroups.get(key);
          if (!g) {
            const name = `${subject.name} Jg${grade} ${track}${parts.length > 1 ? ` ${String.fromCharCode(65 + part)}` : ''}`;
            added.push({ id: `grp-zweig-${grade}-${trackNames(data).indexOf(track)}-${part}-${subject.id}`, name, subjectId: subject.id, teacherIds: [], weeklyHours, ...members, track: { name: track, grade, part } });
          } else if (g.weeklyHours !== weeklyHours || !sameMembers(g, members)) changed.set(g.id, { ...g, weeklyHours, ...members });
        }
      });
    }
  }
  for (const [key, g] of trackGroups) if (!wanted.has(key)) removed.set(g.id, g);

  // Kennungen frei halten, falls ein umbenannter oder gelöschter Zweig sie schon benutzt
  const used = new Set(data.groups.map((g) => g.id));
  for (const g of added) {
    const base = g.id;
    for (let i = 2; used.has(g.id); i++) g.id = `${base}-${i}`;
    used.add(g.id);
  }

  // Schiene je Jahrgang: neue Zweigkurse kommen zu den vorhandenen
  let bands = data.bands.map((b) => (b.groupIds.some((id) => removed.has(id)) ? { ...b, groupIds: b.groupIds.filter((id) => !removed.has(id)) } : b));
  let groups = [...data.groups.filter((g) => !removed.has(g.id)).map((g) => changed.get(g.id) ?? g), ...added];
  for (const grade of new Set(data.curricula.map((c) => c.grade))) {
    const own = groups.filter((g) => g.track?.grade === grade);
    const id = own.find((g) => g.bandId)?.bandId ?? autoBandId(grade);
    const fresh = own.filter((g) => added.includes(g));
    const existing = bands.find((b) => b.id === id);
    const lanes = new Set([...own.filter((g) => g.bandId), ...fresh].map(laneKey));
    if (fresh.length && (existing || lanes.size > 1)) {
      const groupIds = [...(existing?.groupIds ?? []), ...fresh.map((g) => g.id)];
      bands = existing ? bands.map((b) => (b.id === id ? { ...b, groupIds } : b)) : [...bands, { id, name: `Zweige Jg${grade}`, groupIds }];
      groups = groups.map((g) => (groupIds.includes(g.id) && g.bandId !== id ? { ...g, bandId: id } : g));
    } else if (existing && id === autoBandId(grade) && lanes.size < 2 && removed.size) {
      bands = bands.filter((b) => b.id !== id);
      groups = groups.map((g) => (g.bandId === id ? { ...g, bandId: undefined } : g));
    }
  }
  const byId = new Map(groups.map((g) => [g.id, g]));
  return { groups, bands, added: added.map((g) => byId.get(g.id)!), changed: [...changed.values()], removed: [...removed.values()], total };
}

function sameMembers(a: Pick<TeachingGroup, 'studentIds' | 'classCounts'>, b: Pick<TeachingGroup, 'studentIds' | 'classCounts'>): boolean {
  const key = (g: typeof a) => JSON.stringify([[...g.studentIds].sort(), Object.entries(g.classCounts ?? {}).filter(([, n]) => n > 0).sort()]);
  return key(a) === key(b);
}

// ---------- Zweige pflegen ----------

const withTracks = (data: SchoolData, options: string[]): SchoolData['attributeDefs'] => {
  const others = data.attributeDefs.filter((a) => a.key !== TRACK_KEY);
  const def = data.attributeDefs.find((a) => a.key === TRACK_KEY) ?? { key: TRACK_KEY, label: 'Zweig', options, sensitive: false };
  return options.length ? [...others, { ...def, options }] : others;
};

const omit = <T,>(m: Record<string, T>, key: string): Record<string, T> => Object.fromEntries(Object.entries(m).filter(([k]) => k !== key));

export const addTrack = (data: SchoolData, name: string): Partial<SchoolData> => ({ attributeDefs: withTracks(data, [...trackNames(data), name]) });

export function removeTrack(data: SchoolData, name: string): Partial<SchoolData> {
  return {
    attributeDefs: withTracks(data, trackNames(data).filter((t) => t !== name)),
    curricula: data.curricula.map((c) => (c.trackHours ? { ...c, trackHours: omit(c.trackHours, name) } : c)),
    classes: data.classes.map((c) => ({
      ...c,
      track: c.track === name ? undefined : c.track,
      headcount: c.headcount?.counts[TRACK_KEY] ? { ...c.headcount, counts: { ...c.headcount.counts, [TRACK_KEY]: omit(c.headcount.counts[TRACK_KEY], name) } } : c.headcount,
    })),
    students: data.students.map((s) => (s.attributes[TRACK_KEY] === name ? { ...s, attributes: omit(s.attributes, TRACK_KEY) } : s)),
  };
}

export function renameTrack(data: SchoolData, from: string, to: string): Partial<SchoolData> {
  const renamed = { ...data, ...renameOption(data, TRACK_KEY, from, to) };
  return {
    attributeDefs: renamed.attributeDefs,
    students: renamed.students,
    curricula: data.curricula.map((c) => (c.trackHours && from in c.trackHours ? { ...c, trackHours: { ...omit(c.trackHours, from), [to]: c.trackHours[from] } } : c)),
    classes: renamed.classes.map((c) => (c.track === from ? { ...c, track: to } : c)),
    groups: renamed.groups.map((g) => (g.track?.name === from ? { ...g, name: g.name.replace(` ${from}`, () => ` ${to}`), track: { ...g.track, name: to } } : g)),
  };
}

/** Zweig in einem Jahrgang führen oder nicht (entfernt die Spalte samt Stunden). */
export const setGradeTrack = (data: SchoolData, grade: number, track: string, on: boolean): Partial<SchoolData> => ({
  curricula: data.curricula.map((c) => (c.grade !== grade ? c : { ...c, trackHours: on ? { ...c.trackHours, [track]: c.trackHours?.[track] ?? {} } : omit(c.trackHours ?? {}, track) })),
});

/** Stunden eines Zweigs setzen; `undefined` = wie „alle“. */
export const setTrackHours = (data: SchoolData, grade: number, track: string, subjectId: ID, hours: number | undefined): Partial<SchoolData> => ({
  curricula: data.curricula.map((c) => {
    if (c.grade !== grade) return c;
    const own = omit(c.trackHours?.[track] ?? {}, subjectId);
    return { ...c, trackHours: { ...c.trackHours, [track]: hours === undefined ? own : { ...own, [subjectId]: hours } } };
  }),
});
