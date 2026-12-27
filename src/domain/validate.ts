// Regelwerk (Abschnitt 3): harte und weiche Constraints.
// Wird vom Planungs-Board (Echtzeit-Kollisionsprüfung beim Drag & Drop),
// vom Ringtausch-Assistenten und von der Plan-Prüfung genutzt.
// Der Solver hat eine eigene, inkrementelle Implementierung derselben Regeln.

import type { ID, Placement, Room } from './types';
import { DAY_NAMES, slotKey } from './types';
import type { PlanModel } from './model';
import { fmtSlot, isPartTime, isStrict, unitLabel } from './model';
import type { LessonUnit } from './units';

export type Level = 'hard' | 'soft';

export interface Reason {
  level: Level;
  rule: string; // 'HC-01' …
  text: string;
}

export interface SlotEvaluation {
  level: 'ok' | 'soft' | 'hard';
  reasons: Reason[];
  rooms: Record<ID, ID>;
}

export type PlacementMap = Map<string, Placement>;

export function toPlacementMap(placements: Placement[]): PlacementMap {
  return new Map(placements.map((p) => [p.unitId, p]));
}

/** Belegungsindex über alle Platzierungen (optional ohne eine Einheit). */
export interface Occupancy {
  slotUnits: Map<string, string[]>;
  teacherSlots: Map<ID, Set<string>>;
  profileSlots: Map<number, Set<string>>;
  roomSlots: Map<ID, Map<string, number>>;
  groupDays: Map<ID, Map<number, number>>;
}

export function buildOccupancy(model: PlanModel, placements: PlacementMap, excludeUnitId?: string): Occupancy {
  const occ: Occupancy = {
    slotUnits: new Map(),
    teacherSlots: new Map(),
    profileSlots: new Map(),
    roomSlots: new Map(),
    groupDays: new Map(),
  };
  for (const pl of placements.values()) {
    if (pl.unitId === excludeUnitId) continue;
    const unit = model.unitById.get(pl.unitId);
    if (!unit) continue;
    for (let i = 0; i < unit.length; i++) {
      const key = slotKey(pl.day, pl.period + i);
      let list = occ.slotUnits.get(key);
      if (!list) occ.slotUnits.set(key, (list = []));
      list.push(unit.id);
      for (const t of model.unitTeachers.get(unit.id) ?? []) {
        let set = occ.teacherSlots.get(t);
        if (!set) occ.teacherSlots.set(t, (set = new Set()));
        set.add(key);
      }
      for (const p of model.unitProfiles.get(unit.id) ?? []) {
        let set = occ.profileSlots.get(p);
        if (!set) occ.profileSlots.set(p, (set = new Set()));
        set.add(key);
      }
      for (const gid of unit.groupIds) {
        const rid = pl.rooms[gid];
        if (!rid) continue;
        let m = occ.roomSlots.get(rid);
        if (!m) occ.roomSlots.set(rid, (m = new Map()));
        m.set(key, (m.get(key) ?? 0) + 1);
      }
    }
    for (const gid of unit.groupIds) {
      let m = occ.groupDays.get(gid);
      if (!m) occ.groupDays.set(gid, (m = new Map()));
      m.set(pl.day, (m.get(pl.day) ?? 0) + 1);
    }
  }
  return occ;
}

function periodsOnDay(set: Set<string> | undefined, day: number, periodCount: number): number[] {
  const out: number[] = [];
  if (!set) return out;
  for (let p = 1; p <= periodCount; p++) if (set.has(slotKey(day, p))) out.push(p);
  return out;
}

export function countGaps(periods: number[]): number {
  if (periods.length < 2) return 0;
  const first = periods[0];
  const last = periods[periods.length - 1];
  return last - first + 1 - periods.length;
}

export interface EvaluateOptions {
  /** Gewünschte Räume (z. B. beim Verschieben die bisherigen) */
  preferRooms?: Record<ID, ID>;
  /** Noch unverteilte Einheiten je Klasse – entscheidet, ob eine Hohlstunde noch gefüllt werden kann */
  remainingByClass?: Map<ID, number>;
  /** Fertiger Index (spart Zeit bei Bewertung aller Slots) */
  occupancy?: Occupancy;
}

/** Ist der Raum in mindestens einem der Slots gesperrt (z. B. von einer anderen Schule belegt)? */
export const roomBlocked = (room: Room, keys: string[]): boolean => keys.some((k) => room.availability?.[k] === 'blocked');

/** Räume für alle Gruppen einer Einheit in einem Slot finden. */
export function assignRooms(
  model: PlanModel,
  occ: Occupancy,
  unit: LessonUnit,
  day: number,
  period: number,
  preferRooms?: Record<ID, ID>,
): { rooms: Record<ID, ID>; missing: { groupId: ID; rule: string; reason: string }[] } {
  const rooms: Record<ID, ID> = {};
  const missing: { groupId: ID; rule: string; reason: string }[] = [];
  const local = new Map<string, number>(); // roomId|slot → zusätzlich belegt
  const keys: string[] = [];
  for (let i = 0; i < unit.length; i++) keys.push(slotKey(day, period + i));

  const isFree = (roomId: ID) => {
    const room = model.roomById.get(roomId);
    if (!room || roomBlocked(room, keys)) return false;
    const m = occ.roomSlots.get(roomId);
    for (const k of keys) {
      const used = (m?.get(k) ?? 0) + (local.get(`${roomId}|${k}`) ?? 0);
      if (used >= room.parallelCapacity) return false;
    }
    return true;
  };

  for (const gid of unit.groupIds) {
    const group = model.groupById.get(gid);
    if (!group) continue;
    const subject = model.subjectById.get(group.subjectId);
    const type = subject?.roomType ?? 'standard';
    const size = model.groupSize.get(gid) ?? 0;
    const fits = (roomId: ID) => {
      const r = model.roomById.get(roomId);
      return !!r && r.type === type && (size === 0 || r.capacity >= size);
    };
    const candidates: ID[] = [];
    const push = (id?: ID) => id && fits(id) && !candidates.includes(id) && candidates.push(id);
    push(preferRooms?.[gid]);
    push(group.preferredRoomId);
    if (group.classId) push(model.classById.get(group.classId)?.roomId);
    const rest = model.data.rooms
      .filter((r) => fits(r.id) && !candidates.includes(r.id))
      .sort((a, b) => a.capacity - b.capacity || a.name.localeCompare(b.name));
    // Stammräume anderer Klassen zuletzt
    const homeRooms = new Set(model.data.classes.map((c) => c.roomId).filter(Boolean));
    rest.sort((a, b) => Number(homeRooms.has(a.id)) - Number(homeRooms.has(b.id)));
    candidates.push(...rest.map((r) => r.id));

    const chosen = candidates.find(isFree);
    if (chosen) {
      rooms[gid] = chosen;
      for (const k of keys) local.set(`${chosen}|${k}`, (local.get(`${chosen}|${k}`) ?? 0) + 1);
    } else {
      rooms[gid] = '';
      const typeLabel = model.data.roomTypes.find((t) => t.id === type)?.label ?? type;
      const anyOfType = model.data.rooms.some((r) => r.type === type);
      const bigEnough = model.data.rooms.filter((r) => fits(r.id));
      const allBlocked = bigEnough.length > 0 && bigEnough.every((r) => roomBlocked(r, keys));
      missing.push({
        groupId: gid,
        rule: allBlocked ? 'HC-08' : 'HC-03',
        reason: !anyOfType
          ? `Kein Raum vom Typ „${typeLabel}“ angelegt (${group.name})`
          : !bigEnough.length
            ? `Kein Raum vom Typ „${typeLabel}“ mit ≥ ${size} Plätzen (${group.name})`
            : allBlocked
              ? `${bigEnough.map((r) => r.name).join(', ')} ${fmtSlot(day, period, unit.length)} gesperrt (${group.name})`
              : `Kein freier Raum vom Typ „${typeLabel}“ für ${group.name}`,
      });
    }
  }
  return { rooms, missing };
}

/**
 * Bewertet, ob eine Einheit in einem Slot platziert werden kann (FR-C3).
 * Erwartet, dass `placements` die Einheit selbst nicht (mehr) enthält bzw.
 * `occupancy` ohne sie gebaut wurde.
 */
export function evaluateSlot(
  model: PlanModel,
  placements: PlacementMap,
  unit: LessonUnit,
  day: number,
  period: number,
  opts: EvaluateOptions = {},
): SlotEvaluation {
  const occ = opts.occupancy ?? buildOccupancy(model, placements, unit.id);
  const reasons: Reason[] = [];
  const settings = model.data.settings;
  const grid = model.data.grid;
  const P = model.periodCount;
  const dayName = DAY_NAMES[day];

  if (!grid.days.includes(day) || period < 1 || period + unit.length - 1 > P) {
    reasons.push({ level: 'hard', rule: 'ZR', text: unit.length > 1 ? 'Doppelstunde passt nicht mehr in den Tag' : 'Außerhalb des Zeitrasters' });
    return { level: 'hard', reasons, rooms: {} };
  }
  const keys: string[] = [];
  for (let i = 0; i < unit.length; i++) keys.push(slotKey(day, period + i));

  // --- Lehrkräfte: HC-01, HC-05, Wunschfrei, SC-01, SC-03, SC-05
  const teacherIds = model.unitTeachers.get(unit.id) ?? [];
  for (const tid of teacherIds) {
    const t = model.teacherById.get(tid);
    if (!t) continue;
    const slots = occ.teacherSlots.get(tid);
    for (const k of keys) {
      const av = t.availability[k];
      if (av === 'blocked') reasons.push({ level: 'hard', rule: 'HC-05', text: `${t.name} ist ${fmtSlot(day, Number(k.split('-')[1]))} gesperrt` });
      else if (av === 'preferred_free') reasons.push({ level: 'soft', rule: 'PRF', text: `${t.name} hat hier Wunschfrei` });
      if (slots?.has(k)) {
        const other = (occ.slotUnits.get(k) ?? []).find((uid) => (model.unitTeachers.get(uid) ?? []).includes(tid));
        const otherUnit = other ? model.unitById.get(other) : undefined;
        reasons.push({
          level: 'hard',
          rule: 'HC-01',
          text: `${t.name} ist ${fmtSlot(day, Number(k.split('-')[1]))} bereits in ${otherUnit ? unitLabel(model, otherUnit) : 'einer anderen Gruppe'} eingeteilt`,
        });
      }
    }
    const before = periodsOnDay(slots, day, P);
    const after = [...new Set([...before, ...keys.map((k) => Number(k.split('-')[1]))])].sort((a, b) => a - b);
    const gapsBefore = countGaps(before);
    const gapsAfter = countGaps(after);
    if (gapsAfter > gapsBefore) {
      reasons.push({ level: 'soft', rule: 'SC-01', text: `Erzeugt ${gapsAfter - gapsBefore === 1 ? 'eine Springstunde' : `${gapsAfter - gapsBefore} Springstunden`} für ${t.name}` });
    }
    if (after.length > settings.maxDailyTeacher) {
      reasons.push({ level: 'soft', rule: 'SC-03', text: `${t.name} hätte ${after.length} Stunden am ${dayName} (max. ${settings.maxDailyTeacher})` });
    }
    if (before.length === 0 && isPartTime(model, t)) {
      const freeDays = grid.days.filter((d) => periodsOnDay(slots, d, P).length === 0);
      if (freeDays.length <= 1) {
        reasons.push({ level: 'soft', rule: 'SC-05', text: `${t.name} (Teilzeit) verliert den letzten unterrichtsfreien Tag` });
      }
    }
  }

  // --- Schüler/Profile: HC-02, HC-07, SC-03
  const profileIdxs = model.unitProfiles.get(unit.id) ?? [];
  const clashClasses = new Set<ID>();
  const gapClasses = new Map<ID, number>(); // Unter-/Mittelstufe
  const waitClasses = new Map<ID, number>(); // Oberstufe oder Wahlfach
  const loadClasses = new Map<ID, number>();
  const newPeriods = keys.map((k) => Number(k.split('-')[1]));
  for (const pi of profileIdxs) {
    const profile = model.profiles[pi];
    const slots = occ.profileSlots.get(pi);
    for (const k of keys) {
      if (slots?.has(k)) clashClasses.add(profile.classId);
    }
    const before = periodsOnDay(slots, day, P);
    const after = [...new Set([...before, ...newPeriods])].sort((a, b) => a - b);
    const addedGaps = countGaps(after) - countGaps(before);
    const strict = isStrict(model, profile);
    const target = strict ? gapClasses : waitClasses;
    if (addedGaps > 0) target.set(profile.classId, Math.max(target.get(profile.classId) ?? 0, addedGaps));
    const max = strict ? settings.maxDailyLower : settings.maxDailyUpper;
    if (after.length > max) loadClasses.set(profile.classId, Math.max(loadClasses.get(profile.classId) ?? 0, after.length));
  }
  for (const cid of clashClasses) {
    const cls = model.classById.get(cid);
    const others = new Set<string>();
    for (const k of keys) {
      for (const uid of occ.slotUnits.get(k) ?? []) {
        if ((model.unitClasses.get(uid) ?? []).includes(cid)) {
          const u = model.unitById.get(uid);
          if (u) others.add(unitLabel(model, u));
        }
      }
    }
    reasons.push({
      level: 'hard',
      rule: 'HC-02',
      text: `Schüler der Klasse ${cls?.name ?? cid} haben hier bereits ${[...others].join(', ') || 'Unterricht'}`,
    });
  }
  for (const [cid, gaps] of gapClasses) {
    const cls = model.classById.get(cid);
    const remaining = opts.remainingByClass?.get(cid);
    const closable = remaining === undefined || remaining > 0;
    reasons.push({
      level: closable ? 'soft' : 'hard',
      rule: 'HC-07',
      text: closable
        ? `Erzeugt ${gaps === 1 ? 'eine Hohlstunde' : `${gaps} Hohlstunden`} für Klasse ${cls?.name} – muss noch geschlossen werden (HC-07)`
        : `Erzeugt ${gaps === 1 ? 'eine Hohlstunde' : `${gaps} Hohlstunden`} für Klasse ${cls?.name}, es sind keine Stunden mehr zum Auffüllen übrig`,
    });
  }
  for (const cid of waitClasses.keys()) {
    if (gapClasses.has(cid)) continue;
    const cls = model.classById.get(cid);
    const lower = (cls?.grade ?? 0) <= settings.lowerGradesUpTo;
    reasons.push({ level: 'soft', rule: 'SC-07', text: lower ? `Wartezeit bis zum Wahlfach für Klasse ${cls?.name}` : `Hohlstunde für Klasse ${cls?.name} (Oberstufe)` });
  }
  for (const [cid, load] of loadClasses) {
    const cls = model.classById.get(cid);
    reasons.push({ level: 'soft', rule: 'SC-03', text: `Klasse ${cls?.name} hätte ${load} Stunden am ${dayName}` });
  }

  // --- Räume: HC-03 / HC-04 / HC-08
  const { rooms, missing } = assignRooms(model, occ, unit, day, period, opts.preferRooms);
  for (const m of missing) reasons.push({ level: 'hard', rule: m.rule, text: m.reason });

  // --- Fach-bezogen: SC-02, SC-04, Doppelstunde über Mittag
  for (const gid of unit.groupIds) {
    const g = model.groupById.get(gid);
    const s = g ? model.subjectById.get(g.subjectId) : undefined;
    if (!g || !s) continue;
    const cnt = occ.groupDays.get(gid)?.get(day) ?? 0;
    if (cnt > 0) reasons.push({ level: 'soft', rule: 'SC-02', text: `${s.name} (${g.name}) findet am ${dayName} bereits statt` });
    if (s.core && !g.elective && period > settings.corePeriodsUpTo) reasons.push({ level: 'soft', rule: 'SC-04', text: `Hauptfach ${s.name} erst in der ${period}. Stunde` });
  }
  if (unit.length === 2 && grid.afternoonFrom && period + 1 === grid.afternoonFrom) {
    reasons.push({ level: 'soft', rule: 'DBL', text: 'Doppelstunde liegt über der Mittagspause' });
  }

  const level = reasons.some((r) => r.level === 'hard') ? 'hard' : reasons.length ? 'soft' : 'ok';
  return { level, reasons, rooms };
}

/** Alle Slots für eine Einheit bewerten (Einfärbung beim Drag-Start). */
export function evaluateAllSlots(
  model: PlanModel,
  placements: PlacementMap,
  unit: LessonUnit,
  opts: Omit<EvaluateOptions, 'occupancy'> = {},
): Map<string, SlotEvaluation> {
  const occ = buildOccupancy(model, placements, unit.id);
  const out = new Map<string, SlotEvaluation>();
  for (const s of model.slots) {
    out.set(slotKey(s.day, s.period), evaluateSlot(model, placements, unit, s.day, s.period, { ...opts, occupancy: occ }));
  }
  return out;
}

// ---------- Prüfung des gesamten Plans ----------

export interface Violation {
  level: Level;
  rule: string;
  text: string;
  unitIds: string[];
  day?: number;
  period?: number;
  classId?: ID;
  teacherId?: ID;
  roomId?: ID;
  weight: number;
}

export interface PlanReport {
  violations: Violation[];
  hard: number;
  soft: number; // gewichtete Strafpunkte
  placed: number;
  unplaced: number;
  byRule: Record<string, number>;
}

const RULE_NAMES: Record<string, string> = {
  'HC-01': 'Lehrer-Doppelbelegung',
  'HC-02': 'Schüler-Doppelbelegung',
  'HC-03': 'Raum-Doppelbelegung / kein Raum',
  'HC-04': 'Raumtyp / Kapazität',
  'HC-05': 'Lehrer-Sperrzeit',
  'HC-06': 'Schienen-Synchronität',
  'HC-07': 'Hohlstunde Unter-/Mittelstufe',
  'HC-08': 'Raum-Sperrzeit',
  'SC-01': 'Lehrer-Springstunde',
  'SC-02': 'Fach mehrfach am Tag',
  'SC-03': 'Tageshöchstlast',
  'SC-04': 'Hauptfach am Nachmittag',
  'SC-05': 'Freier Tag Teilzeit',
  'SC-07': 'Hohlstunde Oberstufe / vor Wahlfach',
  PRF: 'Wunschfrei verletzt',
  DBL: 'Doppelstunde über Mittag',
  FRC: 'Erzwungene Platzierung',
  ZR: 'Zeitraster',
};
export const ruleName = (rule: string) => RULE_NAMES[rule] ?? rule;

export function validatePlan(model: PlanModel, placementsIn: Placement[] | PlacementMap): PlanReport {
  const placements = placementsIn instanceof Map ? placementsIn : toPlacementMap(placementsIn);
  const w = model.data.settings.weights;
  const settings = model.data.settings;
  const grid = model.data.grid;
  const P = model.periodCount;
  const occ = buildOccupancy(model, placements);
  const v: Violation[] = [];
  const push = (x: Omit<Violation, 'weight'> & { weight?: number }) => v.push({ weight: x.level === 'hard' ? 0 : (x.weight ?? 1), ...x });

  // Lehrer
  for (const t of model.data.teachers) {
    const slots = occ.teacherSlots.get(t.id);
    const unitsAt = new Map<string, string[]>();
    for (const [k, uids] of occ.slotUnits) {
      const mine = uids.filter((u) => (model.unitTeachers.get(u) ?? []).includes(t.id));
      if (mine.length) unitsAt.set(k, mine);
    }
    for (const [k, uids] of unitsAt) {
      const [d, p] = k.split('-').map(Number);
      if (uids.length > 1) {
        push({ level: 'hard', rule: 'HC-01', text: `${t.name} ${fmtSlot(d, p)}: ${uids.map((u) => unitLabel(model, model.unitById.get(u)!)).join(' + ')}`, unitIds: uids, day: d, period: p, teacherId: t.id });
      }
      if (t.availability[k] === 'blocked') push({ level: 'hard', rule: 'HC-05', text: `${t.name} ist ${fmtSlot(d, p)} gesperrt`, unitIds: uids, day: d, period: p, teacherId: t.id });
      else if (t.availability[k] === 'preferred_free') push({ level: 'soft', rule: 'PRF', text: `${t.name}: Wunschfrei ${fmtSlot(d, p)} nicht eingehalten`, unitIds: uids, day: d, period: p, teacherId: t.id, weight: w.teacherPreference });
    }
    let busyDays = 0;
    for (const d of grid.days) {
      const periods = periodsOnDay(slots, d, P);
      if (periods.length) busyDays++;
      const gaps = countGaps(periods);
      if (gaps > 0) push({ level: 'soft', rule: 'SC-01', text: `${t.name}: ${gaps} Springstunde${gaps > 1 ? 'n' : ''} am ${DAY_NAMES[d]}`, unitIds: [], day: d, teacherId: t.id, weight: w.teacherGap * gaps });
      if (periods.length > settings.maxDailyTeacher) push({ level: 'soft', rule: 'SC-03', text: `${t.name}: ${periods.length} Stunden am ${DAY_NAMES[d]}`, unitIds: [], day: d, teacherId: t.id, weight: w.dailyLoad * (periods.length - settings.maxDailyTeacher) });
    }
    if (isPartTime(model, t) && busyDays >= grid.days.length && slots && slots.size > 0) {
      push({ level: 'soft', rule: 'SC-05', text: `${t.name} (Teilzeit, ${t.deputat} h) hat keinen unterrichtsfreien Tag`, unitIds: [], teacherId: t.id, weight: w.partTimeFreeDay });
    }
  }

  // Schüler / Klassen (pro Profil, Meldungen je Klasse zusammengefasst)
  const seen = new Set<string>();
  for (const profile of model.profiles) {
    const slots = occ.profileSlots.get(profile.idx);
    const cls = model.classById.get(profile.classId);
    const lower = isStrict(model, profile);
    for (const d of grid.days) {
      // Doppelbelegung
      for (let p = 1; p <= P; p++) {
        const k = slotKey(d, p);
        if (!slots?.has(k)) continue;
        const uids = (occ.slotUnits.get(k) ?? []).filter((u) => (model.unitProfiles.get(u) ?? []).includes(profile.idx));
        if (uids.length > 1) {
          const sig = `HC-02|${profile.classId}|${k}|${uids.slice().sort().join(',')}`;
          if (seen.has(sig)) continue;
          seen.add(sig);
          push({ level: 'hard', rule: 'HC-02', text: `Klasse ${cls?.name} ${fmtSlot(d, p)}: ${uids.map((u) => unitLabel(model, model.unitById.get(u)!)).join(' + ')} (${profile.label})`, unitIds: uids, day: d, period: p, classId: profile.classId });
        }
      }
      const periods = periodsOnDay(slots, d, P);
      const gaps = countGaps(periods);
      if (gaps > 0) {
        const sig = `GAP|${profile.classId}|${d}|${periods.join(',')}`;
        if (!seen.has(sig)) {
          seen.add(sig);
          const uids = periods.flatMap((p) => (occ.slotUnits.get(slotKey(d, p)) ?? []).filter((u) => (model.unitProfiles.get(u) ?? []).includes(profile.idx)));
          if (lower) push({ level: 'hard', rule: 'HC-07', text: `Klasse ${cls?.name}: ${gaps} Hohlstunde${gaps > 1 ? 'n' : ''} am ${DAY_NAMES[d]} (${profile.label})`, unitIds: [...new Set(uids)], day: d, classId: profile.classId });
          else push({ level: 'soft', rule: 'SC-07', text: `Klasse ${cls?.name}: ${gaps} ${profile.elective ? 'Stunde' : 'Hohlstunde'}${gaps > 1 ? 'n' : ''}${profile.elective ? ' Wartezeit' : ''} am ${DAY_NAMES[d]} (${profile.label})`, unitIds: [...new Set(uids)], day: d, classId: profile.classId, weight: w.upperGradeGap * gaps });
        }
      }
      const max = lower ? settings.maxDailyLower : settings.maxDailyUpper;
      if (periods.length > max) {
        const sig = `LOAD|${profile.classId}|${d}|${periods.length}`;
        if (!seen.has(sig)) {
          seen.add(sig);
          push({ level: 'soft', rule: 'SC-03', text: `Klasse ${cls?.name}: ${periods.length} Stunden am ${DAY_NAMES[d]} (max. ${max})`, unitIds: [], day: d, classId: profile.classId, weight: w.dailyLoad * (periods.length - max) });
        }
      }
    }
  }

  // Räume
  for (const r of model.data.rooms) {
    const m = occ.roomSlots.get(r.id);
    if (!m) continue;
    for (const [k, cnt] of m) {
      const blocked = roomBlocked(r, [k]);
      if (cnt <= r.parallelCapacity && !blocked) continue;
      const [d, p] = k.split('-').map(Number);
      const uids = (occ.slotUnits.get(k) ?? []).filter((u) => {
        const pl = placements.get(u);
        return pl && Object.values(pl.rooms).includes(r.id);
      });
      if (cnt > r.parallelCapacity) push({ level: 'hard', rule: 'HC-03', text: `Raum ${r.name} ${fmtSlot(d, p)}: ${cnt} Gruppen gleichzeitig`, unitIds: uids, day: d, period: p, roomId: r.id });
      if (blocked) push({ level: 'hard', rule: 'HC-08', text: `Raum ${r.name} ist ${fmtSlot(d, p)} gesperrt`, unitIds: uids, day: d, period: p, roomId: r.id });
    }
  }

  // Je Platzierung: Raumtyp/Kapazität, fehlender Raum, SC-02, SC-04, Doppelstunde über Mittag, erzwungen
  const groupDayUnits = new Map<string, string[]>();
  for (const pl of placements.values()) {
    const unit = model.unitById.get(pl.unitId);
    if (!unit) continue;
    for (const gid of unit.groupIds) {
      const g = model.groupById.get(gid);
      const s = g ? model.subjectById.get(g.subjectId) : undefined;
      if (!g || !s) continue;
      const rid = pl.rooms[gid];
      const room = rid ? model.roomById.get(rid) : undefined;
      if (!room) push({ level: 'hard', rule: 'HC-03', text: `${g.name} ${fmtSlot(pl.day, pl.period, unit.length)}: kein Raum zugewiesen`, unitIds: [unit.id], day: pl.day, period: pl.period, classId: g.classId });
      else {
        const size = model.groupSize.get(gid) ?? 0;
        if (room.type !== s.roomType) push({ level: 'hard', rule: 'HC-04', text: `${g.name} in ${room.name}: Raumtyp passt nicht (${s.name} braucht ${model.data.roomTypes.find((t) => t.id === s.roomType)?.label ?? s.roomType})`, unitIds: [unit.id], day: pl.day, period: pl.period, roomId: room.id });
        if (size > 0 && room.capacity < size) push({ level: 'hard', rule: 'HC-04', text: `${g.name} in ${room.name}: ${size} Schüler, nur ${room.capacity} Plätze`, unitIds: [unit.id], day: pl.day, period: pl.period, roomId: room.id });
      }
      const key = `${gid}|${pl.day}`;
      let arr = groupDayUnits.get(key);
      if (!arr) groupDayUnits.set(key, (arr = []));
      arr.push(unit.id);
      if (s.core && !g.elective && pl.period > settings.corePeriodsUpTo) {
        push({ level: 'soft', rule: 'SC-04', text: `${g.name}: Hauptfach ${s.name} ${fmtSlot(pl.day, pl.period, unit.length)}`, unitIds: [unit.id], day: pl.day, period: pl.period, classId: g.classId, weight: w.coreAfternoon });
      }
    }
    if (unit.length === 2 && grid.afternoonFrom && pl.period + 1 === grid.afternoonFrom) {
      push({ level: 'soft', rule: 'DBL', text: `${unitLabel(model, unit)}: Doppelstunde über der Mittagspause (${fmtSlot(pl.day, pl.period, 2)})`, unitIds: [unit.id], day: pl.day, period: pl.period, weight: w.doubleOverLunch });
    }
    if (pl.forced) push({ level: 'soft', rule: 'FRC', text: `${unitLabel(model, unit)} ${fmtSlot(pl.day, pl.period, unit.length)} wurde trotz Konflikt erzwungen`, unitIds: [unit.id], day: pl.day, period: pl.period, weight: 0 });
  }
  for (const [key, uids] of groupDayUnits) {
    if (uids.length > 1) {
      const [gid, d] = key.split('|');
      const g = model.groupById.get(gid);
      push({ level: 'soft', rule: 'SC-02', text: `${g?.name}: ${uids.length}× am ${DAY_NAMES[Number(d)]}`, unitIds: uids, day: Number(d), classId: g?.classId, weight: w.sameSubjectDay * (uids.length - 1) });
    }
  }

  const byRule: Record<string, number> = {};
  for (const x of v) byRule[x.rule] = (byRule[x.rule] ?? 0) + 1;
  const hard = v.filter((x) => x.level === 'hard').length;
  const soft = v.filter((x) => x.level === 'soft').reduce((a, x) => a + x.weight, 0);
  const placed = [...placements.keys()].filter((id) => model.unitById.has(id)).length;
  return { violations: v, hard, soft, placed, unplaced: model.units.length - placed, byRule };
}

/** Noch unverteilte Einheiten je Klasse (für die HC-07-Einstufung beim Drag & Drop). */
export function remainingUnitsByClass(model: PlanModel, placements: PlacementMap): Map<ID, number> {
  const m = new Map<ID, number>();
  for (const c of model.data.classes) m.set(c.id, 0);
  for (const u of model.units) {
    if (placements.has(u.id)) continue;
    if (u.groupIds.every((g) => model.groupById.get(g)?.elective)) continue; // Wahlfächer füllen keine Hohlstunde
    for (const cid of model.unitClasses.get(u.id) ?? []) m.set(cid, (m.get(cid) ?? 0) + 1);
  }
  return m;
}
