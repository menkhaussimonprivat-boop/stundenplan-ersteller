// Solver-Engine (Modul D): Konstruktionsheuristik + Late-Acceptance-Hill-Climbing
// mit inkrementellem Scoring. Läuft im Web Worker (siehe worker.ts) und blockiert
// den Haupt-Thread nicht. Harte Regeln HC-01…HC-08, weiche Regeln SC-01…SC-05
// plus Wunschfrei/Doppelstunde-über-Mittag entsprechen domain/validate.ts.

import type { ID, Placement, SchoolData, SoftWeights } from '../domain/types';
import { buildModel, isStrict } from '../domain/model';

export interface SolverOptions {
  timeLimitMs: number;
  seed?: number;
  /** 'keep' = vorhandene Platzierungen als Startlösung, 'rebuild' = nur fixierte behalten */
  mode: 'keep' | 'rebuild';
  weights?: Partial<SoftWeights>;
  /** Einheiten mit Rest-Kollisionen im Plan lassen statt sie ins Backlog zu legen */
  keepConflicts?: boolean;
}

export interface SolverProgress {
  phase: 'build' | 'construct' | 'improve' | 'finalize' | 'done';
  iterations: number;
  hardClash: number;
  hardGap: number;
  soft: number;
  placed: number;
  unplaced: number;
  elapsedMs: number;
  bestHard: number;
  bestSoft: number;
  accepted: number;
}

export interface SolverResult {
  placements: Placement[];
  stats: SolverProgress;
}

export interface SolverHooks {
  onProgress?: (p: SolverProgress) => void;
  shouldStop?: () => boolean;
  yieldFn?: () => Promise<void>;
}

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const HARD_W = 100000;

export async function solve(data: SchoolData, existing: Placement[], options: SolverOptions, hooks: SolverHooks = {}): Promise<SolverResult> {
  const t0 = Date.now();
  const rand = rng(options.seed ?? 12345);
  const model = buildModel(data);
  const W: SoftWeights = { ...data.settings.weights, ...(options.weights ?? {}) };
  const settings = data.settings;
  const grid = data.grid;

  // ---------- Indizes ----------
  const days = grid.days;
  const D = days.length;
  const P = model.periodCount;
  const S = D * P;
  const dayIdx = new Map(days.map((d, i) => [d, i]));
  const slotIdx = (day: number, period: number) => (dayIdx.get(day) ?? 0) * P + (period - 1);
  const slotDay = (s: number) => Math.floor(s / P);
  const slotPeriod = (s: number) => (s % P) + 1;

  const teachers = data.teachers;
  const T = teachers.length;
  const tIdx = new Map(teachers.map((t, i) => [t.id, i]));
  const tBlocked = new Uint8Array(T * S);
  const tPref = new Uint8Array(T * S);
  const tPart = new Uint8Array(T);
  teachers.forEach((t, i) => {
    tPart[i] = t.deputat / (settings.fullTimeDeputat || 1) < settings.partTimeThreshold ? 1 : 0;
    for (const [k, v] of Object.entries(t.availability)) {
      const [d, p] = k.split('-').map(Number);
      if (!dayIdx.has(d) || p < 1 || p > P) continue;
      if (v === 'blocked') tBlocked[i * S + slotIdx(d, p)] = 1;
      else if (v === 'preferred_free') tPref[i * S + slotIdx(d, p)] = 1;
    }
  });

  const profiles = model.profiles;
  const PN = profiles.length;
  const pLower = new Uint8Array(PN);
  const pMax = new Int16Array(PN);
  profiles.forEach((p, i) => {
    pLower[i] = isStrict(model, p) ? 1 : 0;
    pMax[i] = pLower[i] ? settings.maxDailyLower : settings.maxDailyUpper;
  });

  const rooms = data.rooms;
  const R = rooms.length;
  const rIdx = new Map(rooms.map((r, i) => [r.id, i]));
  const rCap = new Int16Array(R);
  const rBlocked = new Uint8Array(R * S);
  rooms.forEach((r, i) => {
    rCap[i] = Math.max(1, r.parallelCapacity);
    for (const [k, v] of Object.entries(r.availability ?? {})) {
      const [d, p] = k.split('-').map(Number);
      if (v === 'blocked' && dayIdx.has(d) && p >= 1 && p <= P) rBlocked[i * S + slotIdx(d, p)] = 1;
    }
  });

  const groups = data.groups;
  const G = groups.length;
  const gIdx = new Map(groups.map((g, i) => [g.id, i]));
  const gCore = new Uint8Array(G);
  const gRoomCands: number[][] = [];
  const homeRooms = new Set(data.classes.map((c) => c.roomId).filter(Boolean));
  groups.forEach((g, i) => {
    const subject = model.subjectById.get(g.subjectId);
    gCore[i] = subject?.core && !g.elective ? 1 : 0;
    const type = subject?.roomType ?? 'standard';
    const size = model.groupSize.get(g.id) ?? 0;
    const fits = (rid?: ID) => {
      const r = rid ? model.roomById.get(rid) : undefined;
      return !!r && r.type === type && (size === 0 || r.capacity >= size);
    };
    const cands: ID[] = [];
    const push = (id?: ID) => id && fits(id) && !cands.includes(id) && cands.push(id);
    push(g.preferredRoomId);
    if (g.classId) push(model.classById.get(g.classId)?.roomId);
    const rest = rooms
      .filter((r) => fits(r.id) && !cands.includes(r.id))
      .sort((a, b) => a.capacity - b.capacity || a.name.localeCompare(b.name))
      .sort((a, b) => Number(homeRooms.has(a.id)) - Number(homeRooms.has(b.id)));
    cands.push(...rest.map((r) => r.id));
    gRoomCands.push(cands.map((id) => rIdx.get(id)!));
  });

  const units = model.units;
  const U = units.length;
  const uIdx = new Map(units.map((u, i) => [u.id, i]));
  const uLen = new Int8Array(U);
  const uTeachers: number[][] = [];
  const uProfiles: number[][] = [];
  const uGroups: number[][] = [];
  const uClasses: ID[][] = [];
  const uPinned = new Uint8Array(U);
  const uStart = new Int32Array(U).fill(-1);
  const uGroupOffset = new Int32Array(U);
  const uSlots: number[][] = []; // zulässige Startslots ohne Lehrer-Sperre und mit mindestens einem nicht gesperrten Raum je Gruppe
  let totalGroupSlots = 0;
  units.forEach((u, i) => {
    uLen[i] = u.length;
    uTeachers.push((model.unitTeachers.get(u.id) ?? []).map((t) => tIdx.get(t)!).filter((x) => x !== undefined));
    uProfiles.push(model.unitProfiles.get(u.id) ?? []);
    uGroups.push(u.groupIds.map((g) => gIdx.get(g)!).filter((x) => x !== undefined));
    uClasses.push(model.unitClasses.get(u.id) ?? []);
    uGroupOffset[i] = totalGroupSlots;
    totalGroupSlots += u.groupIds.length;
  });
  const uRooms = new Int32Array(totalGroupSlots).fill(-1);
  const uPreferRooms = new Int32Array(totalGroupSlots).fill(-1);
  const roomOpen = (r: number, s: number, len: number) => {
    for (let i = 0; i < len; i++) if (rBlocked[r * S + s + i]) return false;
    return true;
  };
  for (let u = 0; u < U; u++) {
    const list: number[] = [];
    for (let s = 0; s < S; s++) {
      if (slotPeriod(s) + uLen[u] - 1 > P) continue;
      let ok = true;
      for (const t of uTeachers[u]) {
        for (let i = 0; i < uLen[u] && ok; i++) if (tBlocked[t * S + s + i]) ok = false;
        if (!ok) break;
      }
      // Gruppen ganz ohne passenden Raum schränken die Slots nicht ein
      if (ok) ok = uGroups[u].every((g) => !gRoomCands[g].length || gRoomCands[g].some((r) => roomOpen(r, s, uLen[u])));
      if (ok) list.push(s);
    }
    uSlots.push(list);
  }
  const classUnits = new Map<ID, number[]>();
  for (let u = 0; u < U; u++) for (const c of uClasses[u]) classUnits.set(c, [...(classUnits.get(c) ?? []), u]);
  const teacherUnits: number[][] = Array.from({ length: T }, () => []);
  for (let u = 0; u < U; u++) for (const t of uTeachers[u]) teacherUnits[t].push(u);

  // ---------- Belegung & Score-Caches ----------
  const tOcc = new Int16Array(T * S);
  const pOcc = new Int16Array(PN * S);
  const rOcc = new Int16Array(R * S);
  const gDay = new Int16Array(G * D);
  const tDayHard = new Float64Array(T * D);
  const tDaySoft = new Float64Array(T * D);
  const tDayBusy = new Uint8Array(T * D);
  const tWeekSoft = new Float64Array(T);
  const pDayClash = new Float64Array(PN * D);
  const pDayGap = new Float64Array(PN * D);
  const pDaySoft = new Float64Array(PN * D);
  const rSlotHard = new Float64Array(R * S);
  const gDaySoft = new Float64Array(G * D);
  const uHard = new Float64Array(U);
  const uSoft = new Float64Array(U);
  let hardClash = 0;
  let hardGap = 0;
  let soft = 0;

  const lunchBefore = grid.afternoonFrom ? grid.afternoonFrom - 1 : -1; // Doppelstunde p,p+1 mit p == lunchBefore liegt über Mittag

  function recTeacherDay(t: number, d: number) {
    let hard = 0;
    let sft = 0;
    let first = -1;
    let last = -1;
    let count = 0;
    const base = t * S + d * P;
    for (let p = 0; p < P; p++) {
      const occ = tOcc[base + p];
      if (occ > 0) {
        if (occ > 1) hard += occ - 1;
        if (tBlocked[base + p]) hard += 1;
        if (tPref[base + p]) sft += W.teacherPreference;
        if (first < 0) first = p;
        last = p;
        count++;
      }
    }
    if (count > 1) sft += (last - first + 1 - count) * W.teacherGap;
    if (count > settings.maxDailyTeacher) sft += (count - settings.maxDailyTeacher) * W.dailyLoad;
    const i = t * D + d;
    hardClash += hard - tDayHard[i];
    soft += sft - tDaySoft[i];
    tDayHard[i] = hard;
    tDaySoft[i] = sft;
    tDayBusy[i] = count > 0 ? 1 : 0;
  }
  function recTeacherWeek(t: number) {
    let sft = 0;
    if (tPart[t]) {
      let busy = 0;
      let any = false;
      for (let d = 0; d < D; d++) if (tDayBusy[t * D + d]) busy++;
      for (let d = 0; d < D && !any; d++) if (tDayBusy[t * D + d]) any = true;
      if (any && busy >= D) sft = W.partTimeFreeDay;
    }
    soft += sft - tWeekSoft[t];
    tWeekSoft[t] = sft;
  }
  function recProfileDay(p: number, d: number) {
    let clash = 0;
    let first = -1;
    let last = -1;
    let count = 0;
    const base = p * S + d * P;
    for (let q = 0; q < P; q++) {
      const occ = pOcc[base + q];
      if (occ > 0) {
        if (occ > 1) clash += occ - 1;
        if (first < 0) first = q;
        last = q;
        count++;
      }
    }
    const gaps = count > 1 ? last - first + 1 - count : 0;
    let gapHard = 0;
    let sft = 0;
    if (pLower[p]) gapHard = gaps;
    else sft += gaps * W.upperGradeGap;
    if (count > pMax[p]) sft += (count - pMax[p]) * W.dailyLoad;
    const i = p * D + d;
    hardClash += clash - pDayClash[i];
    hardGap += gapHard - pDayGap[i];
    soft += sft - pDaySoft[i];
    pDayClash[i] = clash;
    pDayGap[i] = gapHard;
    pDaySoft[i] = sft;
  }
  function recRoomSlot(r: number, s: number) {
    const i = r * S + s;
    const hard = Math.max(0, rOcc[i] - rCap[r]) + (rBlocked[i] && rOcc[i] > 0 ? 1 : 0);
    hardClash += hard - rSlotHard[i];
    rSlotHard[i] = hard;
  }
  function recGroupDay(g: number, d: number) {
    const i = g * D + d;
    const sft = Math.max(0, gDay[i] - 1) * W.sameSubjectDay;
    soft += sft - gDaySoft[i];
    gDaySoft[i] = sft;
  }
  function recUnit(u: number) {
    let hard = 0;
    let sft = 0;
    const s = uStart[u];
    if (s >= 0) {
      const off = uGroupOffset[u];
      const period = slotPeriod(s);
      for (let k = 0; k < uGroups[u].length; k++) {
        if (uRooms[off + k] < 0) hard += 1;
        if (gCore[uGroups[u][k]] && period > settings.corePeriodsUpTo) sft += W.coreAfternoon;
      }
      if (uLen[u] === 2 && period === lunchBefore) sft += W.doubleOverLunch;
    }
    hardClash += hard - uHard[u];
    soft += sft - uSoft[u];
    uHard[u] = hard;
    uSoft[u] = sft;
  }

  function roomFree(r: number, s: number, len: number): boolean {
    for (let i = 0; i < len; i++) if (rBlocked[r * S + s + i] || rOcc[r * S + s + i] >= rCap[r]) return false;
    return true;
  }
  function chooseRoom(g: number, s: number, len: number, prefer: number): number {
    if (prefer >= 0 && gRoomCands[g].includes(prefer) && roomFree(prefer, s, len)) return prefer;
    for (const r of gRoomCands[g]) if (roomFree(r, s, len)) return r;
    return -1;
  }

  function place(u: number, s: number, fixedRooms?: Int32Array) {
    uStart[u] = s;
    const d = slotDay(s);
    const len = uLen[u];
    for (const t of uTeachers[u]) {
      for (let i = 0; i < len; i++) tOcc[t * S + s + i]++;
      recTeacherDay(t, d);
      recTeacherWeek(t);
    }
    for (const p of uProfiles[u]) {
      for (let i = 0; i < len; i++) pOcc[p * S + s + i]++;
      recProfileDay(p, d);
    }
    const off = uGroupOffset[u];
    uGroups[u].forEach((g, k) => {
      gDay[g * D + d]++;
      recGroupDay(g, d);
      const r = fixedRooms ? fixedRooms[k] : chooseRoom(g, s, len, uPreferRooms[off + k]);
      uRooms[off + k] = r;
      if (r >= 0) {
        for (let i = 0; i < len; i++) {
          rOcc[r * S + s + i]++;
          recRoomSlot(r, s + i);
        }
      }
    });
    recUnit(u);
  }
  function unplace(u: number) {
    const s = uStart[u];
    if (s < 0) return;
    const d = slotDay(s);
    const len = uLen[u];
    for (const t of uTeachers[u]) {
      for (let i = 0; i < len; i++) tOcc[t * S + s + i]--;
      recTeacherDay(t, d);
      recTeacherWeek(t);
    }
    for (const p of uProfiles[u]) {
      for (let i = 0; i < len; i++) pOcc[p * S + s + i]--;
      recProfileDay(p, d);
    }
    const off = uGroupOffset[u];
    uGroups[u].forEach((g, k) => {
      gDay[g * D + d]--;
      recGroupDay(g, d);
      const r = uRooms[off + k];
      if (r >= 0) {
        for (let i = 0; i < len; i++) {
          rOcc[r * S + s + i]--;
          recRoomSlot(r, s + i);
        }
      }
      uRooms[off + k] = -1;
    });
    uStart[u] = -1;
    recUnit(u);
  }
  const score = () => (hardClash + hardGap) * HARD_W + soft;

  // ---------- Startlösung ----------
  const fixed = new Set<number>();
  const start = new Map<number, { s: number; rooms: Int32Array }>();
  for (const pl of existing) {
    const u = uIdx.get(pl.unitId);
    if (u === undefined || !dayIdx.has(pl.day) || pl.period < 1 || pl.period + uLen[u] - 1 > P) continue;
    const s = slotIdx(pl.day, pl.period);
    const unit = units[u];
    const rs = new Int32Array(unit.groupIds.length).fill(-1);
    unit.groupIds.forEach((gid, k) => {
      const r = rIdx.get(pl.rooms[gid] ?? '');
      rs[k] = r === undefined ? -1 : r;
      uPreferRooms[uGroupOffset[u] + k] = rs[k];
    });
    if (pl.pinned) {
      uPinned[u] = 1;
      fixed.add(u);
      start.set(u, { s, rooms: rs });
    } else if (options.mode === 'keep' && uSlots[u].includes(s)) start.set(u, { s, rooms: rs }); // inzwischen gesperrte Slots neu planen
  }
  for (const [u, st] of start) {
    // vorhandene Räume übernehmen, falls gültig, sonst neu wählen (fixierte Stunden behalten auch einen gesperrten Raum)
    const unit = units[u];
    const valid = st.rooms.every((r, k) => r >= 0 && gRoomCands[uGroups[u][k]]?.includes(r) && (uPinned[u] || roomOpen(r, st.s, uLen[u]))) && unit.groupIds.length === st.rooms.length;
    place(u, st.s, valid ? st.rooms : undefined);
  }

  const report = (phase: SolverProgress['phase'], iterations: number, accepted: number): SolverProgress => {
    let placed = 0;
    for (let u = 0; u < U; u++) if (uStart[u] >= 0) placed++;
    return { phase, iterations, hardClash, hardGap, soft, placed, unplaced: U - placed, elapsedMs: Date.now() - t0, bestHard: bestHardScore, bestSoft: bestSoftScore, accepted };
  };
  let bestHardScore = Infinity;
  let bestSoftScore = Infinity;
  let bestStart = new Int32Array(U);
  let bestRooms = new Int32Array(totalGroupSlots);
  const snapshotBest = () => {
    bestHardScore = hardClash + hardGap;
    bestSoftScore = soft;
    bestStart = uStart.slice();
    bestRooms = uRooms.slice();
  };
  hooks.onProgress?.(report('build', 0, 0));

  // Konstruktion: schwierigste Einheiten zuerst
  const order = [...Array(U).keys()].filter((u) => uStart[u] < 0);
  order.sort((a, b) => {
    const band = (u: number) => (units[u].bandId ? 1 : 0);
    return (
      band(b) - band(a) ||
      uGroups[b].length - uGroups[a].length ||
      uLen[b] - uLen[a] ||
      uSlots[a].length - uSlots[b].length ||
      uProfiles[b].length - uProfiles[a].length ||
      uTeachers[b].length - uTeachers[a].length
    );
  });
  let lastYield = Date.now();
  let lastReport = Date.now();
  const maybeYield = async (phase: SolverProgress['phase'], it: number, acc: number) => {
    const now = Date.now();
    if (now - lastReport > 150) {
      hooks.onProgress?.(report(phase, it, acc));
      lastReport = now;
    }
    if (hooks.yieldFn && now - lastYield > 40) {
      await hooks.yieldFn();
      lastYield = Date.now();
    }
  };
  for (let i = 0; i < order.length; i++) {
    const u = order[i];
    const cands = uSlots[u].length ? uSlots[u] : allStartSlots(u);
    if (!cands.length) continue;
    let best = -1;
    let bestScore = Infinity;
    let ties = 0;
    for (const s of cands) {
      place(u, s);
      const sc = score();
      unplace(u);
      if (sc < bestScore) {
        bestScore = sc;
        best = s;
        ties = 1;
      } else if (sc === bestScore) {
        ties++;
        if (rand() < 1 / ties) best = s;
      }
    }
    place(u, best);
    if (i % 10 === 0) await maybeYield('construct', 0, 0);
    if (hooks.shouldStop?.()) break;
  }
  snapshotBest();
  hooks.onProgress?.(report('construct', 0, 0));

  // ---------- Verbesserung: Late Acceptance Hill Climbing ----------
  const L = 400;
  const history = new Float64Array(L).fill(score());
  let current = score();
  let iterations = 0;
  let accepted = 0;
  const movable = [...Array(U).keys()].filter((u) => !uPinned[u] && uStart[u] >= 0 && uSlots[u].length > 1);
  let hot: number[] = [];
  const refreshHot = (scanAll = false) => {
    hot = [];
    const pool = scanAll ? [...Array(U).keys()].filter((u) => !uPinned[u]) : movable;
    for (const u of pool) {
      const s = uStart[u];
      if (s < 0) continue;
      const d = slotDay(s);
      let bad = uHard[u] > 0;
      if (!bad) for (const t of uTeachers[u]) if (tDayHard[t * D + d] > 0) { bad = true; break; }
      if (!bad) for (const p of uProfiles[u]) if (pDayClash[p * D + d] > 0 || pDayGap[p * D + d] > 0) { bad = true; break; }
      if (!bad) {
        const off = uGroupOffset[u];
        for (let k = 0; k < uGroups[u].length && !bad; k++) {
          const r = uRooms[off + k];
          if (r >= 0) for (let i = 0; i < uLen[u]; i++) if (rSlotHard[r * S + s + i] > 0) { bad = true; break; }
        }
      }
      if (bad) hot.push(u);
    }
  };
  const deadline = t0 + options.timeLimitMs;
  let lastImprovement = 0;
  if (movable.length > 0) {
    refreshHot();
    while (Date.now() < deadline) {
      if (hooks.shouldStop?.()) break;
      if (iterations % 300 === 0) refreshHot();
      iterations++;
      // Bei langer Stagnation: zurück zur besten Lösung (die Suche driftet sonst auf Plateaus weg)
      if (iterations - lastImprovement > 400000) {
        for (let u = 0; u < U; u++) unplace(u);
        for (let u = 0; u < U; u++) if (bestStart[u] >= 0) place(u, bestStart[u], bestRooms.slice(uGroupOffset[u], uGroupOffset[u] + uGroups[u].length));
        current = score();
        history.fill(current);
        lastImprovement = iterations;
      }
      const useHot = hot.length > 0 && rand() < 0.5;
      const u1 = useHot ? hot[Math.floor(rand() * hot.length)] : movable[Math.floor(rand() * movable.length)];
      const s1 = uStart[u1];
      const r = rand();
      let newScore: number;
      let undo: () => void;
      if (r < 0.15 && uTeachers[u1].length > 0) {
        // Tausch mit einer Einheit derselben Lehrkraft (gegen Springstunden)
        const pool = teacherUnits[uTeachers[u1][Math.floor(rand() * uTeachers[u1].length)]];
        const u2 = pool[Math.floor(rand() * pool.length)];
        if (u2 === undefined || u2 === u1 || uPinned[u2] || uStart[u2] < 0 || uLen[u2] !== uLen[u1]) continue;
        const s2 = uStart[u2];
        if (!uSlots[u1].includes(s2) || !uSlots[u2].includes(s1)) continue;
        unplace(u1);
        unplace(u2);
        place(u1, s2);
        place(u2, s1);
        newScore = score();
        undo = () => {
          unplace(u1);
          unplace(u2);
          place(u1, s1);
          place(u2, s2);
        };
      } else if (r < 0.6 || uClasses[u1].length === 0) {
        // Verschieben
        const cands = uSlots[u1];
        const s2 = cands[Math.floor(rand() * cands.length)];
        if (s2 === s1) continue;
        unplace(u1);
        place(u1, s2);
        newScore = score();
        undo = () => {
          unplace(u1);
          place(u1, s1);
        };
      } else {
        // Tausch mit einer Einheit derselben Klasse und Länge
        const cls = uClasses[u1][Math.floor(rand() * uClasses[u1].length)];
        const pool = classUnits.get(cls) ?? [];
        const u2 = pool[Math.floor(rand() * pool.length)];
        if (u2 === undefined || u2 === u1 || uPinned[u2] || uStart[u2] < 0 || uLen[u2] !== uLen[u1]) continue;
        const s2 = uStart[u2];
        if (!uSlots[u1].includes(s2) || !uSlots[u2].includes(s1)) continue;
        unplace(u1);
        unplace(u2);
        place(u1, s2);
        place(u2, s1);
        newScore = score();
        undo = () => {
          unplace(u1);
          unplace(u2);
          place(u1, s1);
          place(u2, s2);
        };
      }
      const k = iterations % L;
      if (newScore <= current || newScore <= history[k]) {
        current = newScore;
        accepted++;
        const h = hardClash + hardGap;
        if (h < bestHardScore || (h === bestHardScore && soft < bestSoftScore)) {
          snapshotBest();
          lastImprovement = iterations;
        }
      } else {
        undo();
      }
      history[k] = current;
      if (iterations % 500 === 0) {
        await maybeYield('improve', iterations, accepted);
        if (bestHardScore === 0 && bestSoftScore === 0) break;
      }
    }
  }

  // ---------- Abschluss: beste Lösung, Rest-Kollisionen ins Backlog ----------
  for (let u = 0; u < U; u++) unplace(u);
  for (let u = 0; u < U; u++) {
    if (bestStart[u] >= 0) {
      const rs = bestRooms.slice(uGroupOffset[u], uGroupOffset[u] + uGroups[u].length);
      place(u, bestStart[u], rs);
    }
  }
  let changed = !options.keepConflicts;
  let guard = 0;
  while (hardClash > 0 && changed && guard++ < U) {
    changed = false;
    refreshHot(true);
    // größte Entlastung zuerst
    const gains = hot
      .filter((u) => !uPinned[u])
      .map((u) => {
        const before = hardClash;
        const s = uStart[u];
        const rs = uRooms.slice(uGroupOffset[u], uGroupOffset[u] + uGroups[u].length);
        unplace(u);
        const gain = before - hardClash;
        place(u, s, rs);
        return { u, gain };
      })
      .filter((x) => x.gain > 0)
      .sort((a, b) => b.gain - a.gain);
    if (gains.length) {
      unplace(gains[0].u);
      changed = true;
    }
  }

  const placements: Placement[] = [];
  for (let u = 0; u < U; u++) {
    const s = uStart[u];
    if (s < 0) continue;
    const unit = units[u];
    const roomsMap: Record<ID, ID> = {};
    unit.groupIds.forEach((gid, k) => {
      const r = uRooms[uGroupOffset[u] + k];
      roomsMap[gid] = r >= 0 ? rooms[r].id : '';
    });
    const prev = existing.find((p) => p.unitId === unit.id);
    placements.push({ unitId: unit.id, day: days[slotDay(s)], period: slotPeriod(s), rooms: roomsMap, pinned: prev?.pinned || undefined });
  }
  const stats = report('done', iterations, accepted);
  hooks.onProgress?.(stats);
  return { placements, stats };

  function allStartSlots(u: number): number[] {
    const list: number[] = [];
    for (let s = 0; s < S; s++) if (slotPeriod(s) + uLen[u] - 1 <= P) list.push(s);
    return list;
  }
}
