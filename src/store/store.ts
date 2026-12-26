import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { ID, Placement, Scenario, SchoolData } from '../domain/types';
import { emptySchool } from '../domain/types';
import { createDemoSchool } from '../domain/demo';
import { withoutClass } from '../domain/headcount';
import demoPlan from '../domain/demo-plan.json';

export type Role = { kind: 'admin' } | { kind: 'teacher'; teacherId: ID } | { kind: 'student'; studentId: ID };

export type EntityKey = 'subjects' | 'teachers' | 'rooms' | 'classes' | 'students' | 'groups' | 'bands';

const HISTORY_LIMIT = 100;

export function uid(prefix = 'id'): string {
  const rnd = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${rnd}`;
}

export function demoSchoolWithPlan(): SchoolData {
  const data = createDemoSchool();
  data.scenarios[0].placements = demoPlan as unknown as Placement[];
  data.scenarios[0].name = 'Entwurf 1';
  return data;
}

export interface AppState {
  data: SchoolData;
  past: Placement[][];
  future: Placement[][];
  role: Role;
  hydrated: boolean;

  replaceData: (data: SchoolData) => void;
  patch: (partial: Partial<SchoolData>) => void;
  upsert: <K extends EntityKey>(key: K, item: SchoolData[K][number]) => void;
  remove: (key: EntityKey, id: ID) => void;
  setRole: (role: Role) => void;
  audit: (action: string) => void;

  activeScenario: () => Scenario;
  placements: () => Placement[];
  setPlacements: (placements: Placement[], undoable?: boolean) => void;
  placeUnit: (unitId: string, day: number, period: number, rooms: Record<ID, ID>, opts?: { forced?: boolean }) => void;
  unplaceUnit: (unitId: string) => void;
  togglePin: (unitId: string) => void;
  setRoom: (unitId: string, groupId: ID, roomId: ID) => void;
  undo: () => void;
  redo: () => void;

  addScenario: (name: string, placements?: Placement[]) => ID;
  duplicateScenario: (id: ID, name?: string) => ID;
  renameScenario: (id: ID, name: string) => void;
  deleteScenario: (id: ID) => void;
  setActiveScenario: (id: ID) => void;
  setLiveScenario: (id?: ID) => void;
}

function safeStorage() {
  try {
    const s = window.localStorage;
    s.getItem('__probe');
    return s;
  } catch {
    const mem = new Map<string, string>();
    return {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k),
    } as Storage;
  }
}

export const useStore = create<AppState>()(
  persist(
    (set, get) => ({
      data: demoSchoolWithPlan(),
      past: [],
      future: [],
      role: { kind: 'admin' },
      hydrated: false,

      replaceData: (data) => set({ data: migrate(data), past: [], future: [] }),
      patch: (partial) => set((s) => ({ data: { ...s.data, ...partial } })),
      upsert: (key, item) =>
        set((s) => {
          const list = s.data[key] as { id: ID }[];
          const exists = list.some((x) => x.id === item.id);
          const next = exists ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item];
          return { data: { ...s.data, [key]: next } };
        }),
      remove: (key, id) =>
        set((s) => {
          const d = { ...s.data, [key]: (s.data[key] as { id: ID }[]).filter((x) => x.id !== id) } as SchoolData;
          // Referenzen bereinigen
          if (key === 'teachers') d.groups = d.groups.map((g) => (g.teacherIds.includes(id) ? { ...g, teacherIds: g.teacherIds.filter((t) => t !== id) } : g));
          if (key === 'teachers') d.classes = d.classes.map((c) => (c.teacherId === id ? { ...c, teacherId: undefined } : c));
          if (key === 'rooms') d.classes = d.classes.map((c) => (c.roomId === id ? { ...c, roomId: undefined } : c));
          if (key === 'students') d.groups = d.groups.map((g) => (g.studentIds.includes(id) ? { ...g, studentIds: g.studentIds.filter((x) => x !== id) } : g));
          if (key === 'classes') {
            d.students = d.students.filter((st) => st.classId !== id);
            d.groups = d.groups.filter((g) => g.classId !== id).map((g) => withoutClass(g, id));
          }
          if (key === 'groups') d.bands = d.bands.map((b) => (b.groupIds.includes(id) ? { ...b, groupIds: b.groupIds.filter((g) => g !== id) } : b));
          if (key === 'bands') d.groups = d.groups.map((g) => (g.bandId === id ? { ...g, bandId: undefined } : g));
          if (key === 'subjects') d.groups = d.groups.filter((g) => g.subjectId !== id);
          return { data: d };
        }),
      setRole: (role) => set({ role }),
      audit: (action) =>
        set((s) => {
          const actor = s.role.kind === 'admin' ? 'Schulleitung' : s.role.kind === 'teacher' ? `Lehrkraft ${s.role.teacherId}` : `Schüler ${s.role.studentId}`;
          const entry = { ts: new Date().toISOString(), actor, action };
          return { data: { ...s.data, auditLog: [entry, ...s.data.auditLog].slice(0, 500) } };
        }),

      activeScenario: () => {
        const d = get().data;
        return d.scenarios.find((sc) => sc.id === d.activeScenarioId) ?? d.scenarios[0];
      },
      placements: () => get().activeScenario()?.placements ?? [],
      setPlacements: (placements, undoable = true) =>
        set((s) => {
          const active = s.data.activeScenarioId;
          const current = s.data.scenarios.find((sc) => sc.id === active)?.placements ?? [];
          const scenarios = s.data.scenarios.map((sc) => (sc.id === active ? { ...sc, placements } : sc));
          return {
            data: { ...s.data, scenarios },
            past: undoable ? [...s.past.slice(-(HISTORY_LIMIT - 1)), current] : s.past,
            future: undoable ? [] : s.future,
          };
        }),
      placeUnit: (unitId, day, period, rooms, opts) => {
        const list = get().placements();
        const prev = list.find((p) => p.unitId === unitId);
        const next: Placement = { unitId, day, period, rooms, pinned: prev?.pinned, forced: opts?.forced || undefined };
        get().setPlacements([...list.filter((p) => p.unitId !== unitId), next]);
      },
      unplaceUnit: (unitId) => get().setPlacements(get().placements().filter((p) => p.unitId !== unitId)),
      togglePin: (unitId) => get().setPlacements(get().placements().map((p) => (p.unitId === unitId ? { ...p, pinned: !p.pinned } : p))),
      setRoom: (unitId, groupId, roomId) =>
        get().setPlacements(get().placements().map((p) => (p.unitId === unitId ? { ...p, rooms: { ...p.rooms, [groupId]: roomId } } : p))),
      undo: () =>
        set((s) => {
          if (!s.past.length) return {};
          const prev = s.past[s.past.length - 1];
          const active = s.data.activeScenarioId;
          const current = s.data.scenarios.find((sc) => sc.id === active)?.placements ?? [];
          return {
            data: { ...s.data, scenarios: s.data.scenarios.map((sc) => (sc.id === active ? { ...sc, placements: prev } : sc)) },
            past: s.past.slice(0, -1),
            future: [current, ...s.future].slice(0, HISTORY_LIMIT),
          };
        }),
      redo: () =>
        set((s) => {
          if (!s.future.length) return {};
          const next = s.future[0];
          const active = s.data.activeScenarioId;
          const current = s.data.scenarios.find((sc) => sc.id === active)?.placements ?? [];
          return {
            data: { ...s.data, scenarios: s.data.scenarios.map((sc) => (sc.id === active ? { ...sc, placements: next } : sc)) },
            past: [...s.past, current].slice(-HISTORY_LIMIT),
            future: s.future.slice(1),
          };
        }),

      addScenario: (name, placements = []) => {
        const id = uid('sc');
        set((s) => ({
          data: { ...s.data, scenarios: [...s.data.scenarios, { id, name, createdAt: new Date().toISOString(), placements }], activeScenarioId: id },
          past: [],
          future: [],
        }));
        return id;
      },
      duplicateScenario: (id, name) => {
        const src = get().data.scenarios.find((sc) => sc.id === id);
        return get().addScenario(name ?? `${src?.name ?? 'Entwurf'} (Kopie)`, src ? src.placements.map((p) => ({ ...p, rooms: { ...p.rooms } })) : []);
      },
      renameScenario: (id, name) => set((s) => ({ data: { ...s.data, scenarios: s.data.scenarios.map((sc) => (sc.id === id ? { ...sc, name } : sc)) } })),
      deleteScenario: (id) =>
        set((s) => {
          if (s.data.scenarios.length <= 1) return {};
          const scenarios = s.data.scenarios.filter((sc) => sc.id !== id);
          const activeScenarioId = s.data.activeScenarioId === id ? scenarios[0].id : s.data.activeScenarioId;
          const liveScenarioId = s.data.liveScenarioId === id ? undefined : s.data.liveScenarioId;
          return { data: { ...s.data, scenarios, activeScenarioId, liveScenarioId }, past: [], future: [] };
        }),
      setActiveScenario: (id) => set((s) => ({ data: { ...s.data, activeScenarioId: id }, past: [], future: [] })),
      setLiveScenario: (id) => set((s) => ({ data: { ...s.data, liveScenarioId: id } })),
    }),
    {
      name: 'stundenplan-schulleitung-v1',
      storage: createJSONStorage(safeStorage),
      partialize: (s) => ({ data: s.data, role: s.role }),
      merge: (persisted, current) => {
        const p = persisted as Partial<AppState> | undefined;
        return { ...current, ...(p ?? {}), data: p?.data ? migrate(p.data) : current.data, hydrated: true };
      },
      onRehydrateStorage: () => (state) => {
        state && useStore.setState({ hydrated: true });
      },
    },
  ),
);

/** Fehlende Felder älterer Datenstände ergänzen. */
export function migrate(input: SchoolData): SchoolData {
  const base = emptySchool();
  const d: SchoolData = { ...base, ...input, settings: { ...base.settings, ...(input.settings ?? {}), weights: { ...base.settings.weights, ...(input.settings?.weights ?? {}) } } };
  if (!d.scenarios?.length) d.scenarios = base.scenarios;
  if (!d.scenarios.some((s) => s.id === d.activeScenarioId)) d.activeScenarioId = d.scenarios[0].id;
  d.auditLog = d.auditLog ?? [];
  d.roomTypes = d.roomTypes?.length ? d.roomTypes : base.roomTypes;
  d.attributeDefs = d.attributeDefs ?? base.attributeDefs;
  d.groups = (d.groups ?? []).map((g) => ({ ...g, teacherIds: g.teacherIds ?? [], studentIds: g.studentIds ?? [] }));
  d.teachers = (d.teachers ?? []).map((t) => ({ ...t, availability: t.availability ?? {}, subjectIds: t.subjectIds ?? [] }));
  return d;
}

// Selektoren
export const selectPlacements = (s: AppState) => s.data.scenarios.find((sc) => sc.id === s.data.activeScenarioId)?.placements ?? [];
export const selectLivePlacements = (s: AppState) => (s.data.liveScenarioId ? s.data.scenarios.find((sc) => sc.id === s.data.liveScenarioId)?.placements : undefined);
