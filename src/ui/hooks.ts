import { useMemo } from 'react';
import { useStore, selectPlacements } from '../store/store';
import { buildModel, type PlanModel } from '../domain/model';
import { toPlacementMap, validatePlan, type PlanReport } from '../domain/validate';
import type { Placement } from '../domain/types';

/** Modell mit Indizes – wird nur neu gebaut, wenn Stammdaten sich ändern (nicht bei Platzierungen). */
export function useModel(): PlanModel {
  const d = useStore((s) => s.data);
  return useMemo(
    () => buildModel(d),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [d.settings, d.grid, d.roomTypes, d.attributeDefs, d.subjects, d.teachers, d.rooms, d.classes, d.students, d.groups, d.bands, d.curricula],
  );
}

export function usePlacements(): Placement[] {
  return useStore(selectPlacements);
}

export function usePlacementMap() {
  const placements = usePlacements();
  return useMemo(() => toPlacementMap(placements), [placements]);
}

export function useReport(model: PlanModel, placements: Placement[]): PlanReport {
  return useMemo(() => validatePlan(model, placements), [model, placements]);
}
