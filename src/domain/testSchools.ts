// Beispiele für die Tests zu Zweigen und Wahlfächern, abgeleitet von der Beispielschule.

import { createDemoSchool } from './demo';
import { toSummary } from './headcount';
import { addTrack, planCourses, setGradeTrack, setTrackHours } from './tracks';
import { TRACK_KEY, type SchoolData, type Subject } from './types';

export const demo = createDemoSchool();
export const clone = (d: SchoolData): SchoolData => JSON.parse(JSON.stringify(d));
export const merge = (d: SchoolData, p: Partial<SchoolData>): SchoolData => ({ ...d, ...p });
export const apply = (d: SchoolData): SchoolData => {
  const { groups, bands } = planCourses(d);
  return { ...d, groups, bands };
};
const subject = (id: string, name: string, p: Partial<Subject> = {}): Subject => ({ id, name, short: name.slice(0, 2), color: '#888888', roomType: 'standard', doubleLessons: false, core: false, groupMode: 'class', ...p });

/** Jahrgang 8 wie in Bayern: sprachlich 4 h Spanisch, naturwissenschaftlich 2 h Chemie + 2 h Profil. */
export function withTracks(): SchoolData {
  let d = clone(demo);
  d.subjects.push(subject('spa', 'Spanisch', { core: true }), subject('prof', 'Profilstunden'));
  for (const t of ['Sprachlich', 'Naturwiss.']) {
    d = merge(d, addTrack(d, t));
    d = merge(d, setGradeTrack(d, 8, t, true));
  }
  d = merge(d, setTrackHours(d, 8, 'Sprachlich', 'spa', 4));
  d = merge(d, setTrackHours(d, 8, 'Sprachlich', 'ch', 0));
  d = merge(d, setTrackHours(d, 8, 'Naturwiss.', 'prof', 2));
  return clone(d);
}
/** Beide 8. Klassen gemischt, jede zweite Person sprachlich */
export function mixed(): SchoolData {
  const d = withTracks();
  let i = 0;
  for (const s of d.students) if (s.classId.startsWith('c-8')) s.attributes[TRACK_KEY] = i++ % 2 ? 'Sprachlich' : 'Naturwiss.';
  for (const c of d.classes) if (c.grade === 8) c.mixedTracks = true;
  return d;
}

/** Chor mit 30 Teilnehmern aus allen Jahrgängen, ohne Namen */
export const withElective = (summary: boolean): SchoolData => {
  const d = clone(summary ? toSummary(demo, demo.classes.map((c) => c.id)) : demo);
  d.groups.push({ id: 'chor', name: 'Chor', subjectId: 'mu', teacherIds: [], weeklyHours: 2, studentIds: [], elective: { grades: [5, 6, 7, 8, 9, 10], size: 30 } });
  return d;
};
