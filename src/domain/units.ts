import type { ID, SchoolData, TeachingGroup } from './types';
import { laneKey } from './headcount';

/**
 * Planungseinheit (Atom des Planungs-Boards und des Solvers).
 * Eine Lerngruppe mit 4 Wochenstunden und Doppelstunden-Pflicht ergibt zwei
 * Einheiten der Länge 2; eine Schiene ergibt Einheiten mit allen Gruppen, die in
 * dieser Stunde gleichzeitig laufen (HC-06 ist damit konstruktiv erfüllt).
 */
export interface LessonUnit {
  id: string;
  bandId?: ID;
  groupIds: ID[];
  length: 1 | 2;
  index: number;
}

export function deriveUnits(data: SchoolData): LessonUnit[] {
  const units: LessonUnit[] = [];
  const subjectById = new Map(data.subjects.map((s) => [s.id, s]));
  const groupById = new Map(data.groups.map((g) => [g.id, g]));
  const inBand = new Set<ID>();

  for (const band of data.bands) {
    const groups = band.groupIds.map((id) => groupById.get(id)).filter((g) => !!g);
    if (groups.length === 0) continue;
    groups.forEach((g) => inBand.add(g.id));
    pushBandUnits(units, band.id, groups, (g) => !!subjectById.get(g.subjectId)?.doubleLessons);
  }

  for (const group of data.groups) {
    if (inBand.has(group.id)) continue;
    const doubles = !!subjectById.get(group.subjectId)?.doubleLessons;
    pushUnits(units, `g:${group.id}`, group.weeklyHours, doubles, [group.id]);
  }
  return units;
}

/**
 * Eine Schiene Stunde für Stunde: Jede Gruppe läuft so lange, wie sie Wochenstunden hat.
 * Kurse desselben Zweigs folgen aufeinander (Spanisch 4 h neben Chemie 2 h + Profil 2 h).
 */
function pushBandUnits(out: LessonUnit[], bandId: ID, groups: TeachingGroup[], isDouble: (g: TeachingGroup) => boolean) {
  const lanes = new Map<string, TeachingGroup[]>();
  for (const g of groups) lanes.set(laneKey(g), [...(lanes.get(laneKey(g)) ?? []), g]);
  // Doppelstundenfächer zuerst, damit sie in allen Zweigen auf denselben Stunden liegen
  const rank = (g: TeachingGroup) => (isDouble(g) ? (g.weeklyHours % 2 === 0 ? 0 : 1) : 2);
  const rows = [...lanes.values()].map((lane) =>
    [...lane].sort((a, b) => rank(a) - rank(b) || b.weeklyHours - a.weeklyHours).flatMap((g) => Array.from({ length: Math.max(0, Math.round(g.weeklyHours)) }, () => g)),
  );
  const hours = Math.max(0, ...rows.map((r) => r.length));
  const at = (h: number) => rows.map((r) => r[h]).filter((g) => !!g);
  // Zwischen Zweigen genügt ein Doppelstundenfach, sonst müssen alle Gruppen Doppelstunden haben.
  const tracks = groups.some((g) => g.track);
  let index = 0;
  for (let h = 0; h < hours; ) {
    const now = at(h);
    const double = h + 1 < hours && rows.every((r) => r[h] === r[h + 1]) && (tracks ? now.some(isDouble) : now.every(isDouble));
    out.push({ id: `b:${bandId}:${index}`, bandId, groupIds: now.map((g) => g.id), length: double ? 2 : 1, index });
    index++;
    h += double ? 2 : 1;
  }
}

function pushUnits(out: LessonUnit[], prefix: string, hours: number, doubles: boolean, groupIds: ID[]) {
  let index = 0;
  let remaining = Math.max(0, Math.round(hours));
  if (doubles) {
    while (remaining >= 2) {
      out.push({ id: `${prefix}:${index}`, groupIds, length: 2, index });
      index++;
      remaining -= 2;
    }
  }
  while (remaining > 0) {
    out.push({ id: `${prefix}:${index}`, groupIds, length: 1, index });
    index++;
    remaining -= 1;
  }
}
