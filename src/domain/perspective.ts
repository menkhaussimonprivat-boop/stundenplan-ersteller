import type { ID, Placement } from './types';
import type { PlanModel } from './model';

export type Perspective = 'class' | 'teacher' | 'room' | 'student';

export const PERSPECTIVE_LABEL: Record<Perspective, string> = { class: 'Klasse', teacher: 'Lehrkraft', room: 'Raum', student: 'Schüler' };

/** Welche Gruppen einer Platzierung betreffen die gewählte Perspektive/Entität? */
export function relevantGroups(model: PlanModel, p: Placement, perspective: Perspective, entityId: ID): ID[] {
  const unit = model.unitById.get(p.unitId);
  if (!unit) return [];
  switch (perspective) {
    case 'class':
      return unit.groupIds.filter((g) => (model.groupClasses.get(g) ?? []).includes(entityId));
    case 'teacher':
      return unit.groupIds.filter((g) => model.groupById.get(g)?.teacherIds.includes(entityId));
    case 'room':
      return unit.groupIds.filter((g) => p.rooms[g] === entityId);
    case 'student': {
      const sg = new Set(model.studentGroups.get(entityId) ?? []);
      return unit.groupIds.filter((g) => sg.has(g));
    }
  }
}
