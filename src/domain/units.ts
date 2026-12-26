import type { ID, SchoolData } from './types';

/**
 * Planungseinheit (Atom des Planungs-Boards und des Solvers).
 * Eine Lerngruppe mit 4 Wochenstunden und Doppelstunden-Pflicht ergibt zwei
 * Einheiten der Länge 2; eine Schiene ergibt Einheiten, die alle gekoppelten
 * Gruppen gleichzeitig enthalten (HC-06 ist damit konstruktiv erfüllt).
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
    const hours = Math.max(...groups.map((g) => g.weeklyHours));
    const doubles = groups.every((g) => subjectById.get(g.subjectId)?.doubleLessons);
    pushUnits(units, `b:${band.id}`, hours, doubles, groups.map((g) => g.id), band.id);
  }

  for (const group of data.groups) {
    if (inBand.has(group.id)) continue;
    const doubles = !!subjectById.get(group.subjectId)?.doubleLessons;
    pushUnits(units, `g:${group.id}`, group.weeklyHours, doubles, [group.id]);
  }
  return units;
}

function pushUnits(out: LessonUnit[], prefix: string, hours: number, doubles: boolean, groupIds: ID[], bandId?: ID) {
  let index = 0;
  let remaining = Math.max(0, Math.round(hours));
  if (doubles) {
    while (remaining >= 2) {
      out.push({ id: `${prefix}:${index}`, bandId, groupIds, length: 2, index });
      index++;
      remaining -= 2;
    }
  }
  while (remaining > 0) {
    out.push({ id: `${prefix}:${index}`, bandId, groupIds, length: 1, index });
    index++;
    remaining -= 1;
  }
}
