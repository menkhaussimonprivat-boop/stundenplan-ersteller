// Ringtausch-Assistent (FR-C4): schlägt 2er- und 3er-Tauschketten vor, wenn
// ein gewünschter Slot blockiert ist.

import type { ID, Placement, SlotRef } from './types';
import type { PlanModel } from './model';
import { fmtSlot, unitLabel } from './model';
import { buildOccupancy, evaluateSlot, type PlacementMap, type SlotEvaluation } from './validate';

export interface SwapStep {
  unitId: string;
  label: string;
  from?: SlotRef;
  to: SlotRef;
  rooms: Record<ID, ID>;
}

export interface SwapSuggestion {
  steps: SwapStep[];
  description: string;
  softCount: number;
}

const MAX_EVALS = 6000;

export function suggestSwaps(
  model: PlanModel,
  placementsIn: PlacementMap,
  unitId: string,
  target: SlotRef,
  limit = 8,
): { suggestions: SwapSuggestion[]; note?: string } {
  const unit = model.unitById.get(unitId);
  if (!unit) return { suggestions: [], note: 'Einheit nicht gefunden' };
  const base = new Map(placementsIn);
  const own = base.get(unitId);
  base.delete(unitId);

  let evals = 0;
  const ev = (pm: PlacementMap, u: typeof unit, s: SlotRef, prefer?: Record<ID, ID>): SlotEvaluation => {
    evals++;
    return evaluateSlot(model, pm, u, s.day, s.period, { preferRooms: prefer });
  };
  const place = (pm: PlacementMap, uid: string, s: SlotRef, rooms: Record<ID, ID>): PlacementMap => {
    const copy = new Map(pm);
    const prev = placementsIn.get(uid);
    copy.set(uid, { unitId: uid, day: s.day, period: s.period, rooms, pinned: prev?.pinned });
    return copy;
  };
  const stepOf = (uid: string, to: SlotRef, rooms: Record<ID, ID>): SwapStep => {
    const u = model.unitById.get(uid)!;
    const pl = placementsIn.get(uid);
    return { unitId: uid, label: unitLabel(model, u), from: pl ? { day: pl.day, period: pl.period } : undefined, to, rooms };
  };

  const direct = ev(base, unit, target, own?.rooms);
  if (direct.level !== 'hard') {
    return { suggestions: [{ steps: [stepOf(unitId, target, direct.rooms)], description: 'Direkt platzierbar', softCount: direct.reasons.length }] };
  }

  // Blockierer bestimmen
  const occ = buildOccupancy(model, base);
  const teachers = new Set(model.unitTeachers.get(unitId) ?? []);
  const profiles = new Set(model.unitProfiles.get(unitId) ?? []);
  const mustMove = new Set<string>();
  const roomBlockers = new Set<string>();
  const roomProblem = direct.reasons.some((r) => r.rule === 'HC-03');
  const neededTypes = new Set(unit.groupIds.map((g) => model.subjectById.get(model.groupById.get(g)?.subjectId ?? '')?.roomType ?? 'standard'));
  for (let i = 0; i < unit.length; i++) {
    const key = `${target.day}-${target.period + i}`;
    for (const uid of occ.slotUnits.get(key) ?? []) {
      const sharesTeacher = (model.unitTeachers.get(uid) ?? []).some((t) => teachers.has(t));
      const sharesProfile = (model.unitProfiles.get(uid) ?? []).some((p) => profiles.has(p));
      if (sharesTeacher || sharesProfile) mustMove.add(uid);
      else if (roomProblem) {
        const pl = base.get(uid);
        const u = model.unitById.get(uid);
        if (pl && u) {
          const usesType = u.groupIds.some((g) => {
            const r = model.roomById.get(pl.rooms[g] ?? '');
            return r && neededTypes.has(r.type);
          });
          if (usesType) roomBlockers.add(uid);
        }
      }
    }
  }
  const unpinned = (uid: string) => !placementsIn.get(uid)?.pinned;
  const fixedBlocked = [...mustMove].filter((u) => !unpinned(u));
  if (fixedBlocked.length) {
    return { suggestions: [], note: `Blockiert durch fixierte Einheit: ${fixedBlocked.map((u) => unitLabel(model, model.unitById.get(u)!)).join(', ')}` };
  }
  if (direct.reasons.some((r) => r.rule === 'HC-05')) {
    return { suggestions: [], note: 'Eine Lehrkraft ist in diesem Slot gesperrt – kein Tausch möglich.' };
  }
  if (direct.reasons.some((r) => r.rule === 'HC-08')) {
    return { suggestions: [], note: 'Alle passenden Räume sind in diesem Slot gesperrt – kein Tausch möglich.' };
  }

  const candidates: string[][] = [];
  const mm = [...mustMove];
  if (mm.length === 0 && roomBlockers.size) for (const rb of roomBlockers) candidates.push([rb]);
  else if (mm.length === 1) {
    candidates.push(mm);
    if (roomProblem) for (const rb of roomBlockers) if (rb !== mm[0]) candidates.push([mm[0], rb]);
  } else if (mm.length === 2) candidates.push(mm);
  else if (mm.length > 2) return { suggestions: [], note: `${mm.length} Einheiten müssten gleichzeitig weichen – bitte manuell umplanen.` };

  const results: SwapSuggestion[] = [];
  const slotsExcept = (...ex: SlotRef[]) => model.slots.filter((s) => !ex.some((e) => e.day === s.day && e.period === s.period));

  for (const blockers of candidates) {
    if (blockers.some((b) => !unpinned(b))) continue;
    if (blockers.length === 1) {
      const B = model.unitById.get(blockers[0])!;
      const withoutB = new Map(base);
      withoutB.delete(B.id);
      for (const s2 of slotsExcept(target)) {
        if (evals > MAX_EVALS) break;
        const evB = ev(withoutB, B, s2, placementsIn.get(B.id)?.rooms);
        if (evB.level !== 'hard') {
          const pm = place(withoutB, B.id, s2, evB.rooms);
          const evU = ev(pm, unit, target, own?.rooms);
          if (evU.level !== 'hard') {
            results.push(mk([stepOf(B.id, s2, evB.rooms), stepOf(unitId, target, evU.rooms)], evB.reasons.length + evU.reasons.length));
          }
          continue;
        }
        // 3er-Kette: genau ein weiterer Blockierer C in s2
        const occ2 = buildOccupancy(model, withoutB);
        const bT = new Set(model.unitTeachers.get(B.id) ?? []);
        const bP = new Set(model.unitProfiles.get(B.id) ?? []);
        const cs = new Set<string>();
        for (let i = 0; i < B.length; i++) {
          for (const uid of occ2.slotUnits.get(`${s2.day}-${s2.period + i}`) ?? []) {
            if ((model.unitTeachers.get(uid) ?? []).some((t) => bT.has(t)) || (model.unitProfiles.get(uid) ?? []).some((p) => bP.has(p))) cs.add(uid);
          }
        }
        if (cs.size !== 1 || evB.reasons.some((r) => r.rule === 'HC-05' || r.rule === 'HC-08')) continue;
        const C = model.unitById.get([...cs][0])!;
        if (!unpinned(C.id) || C.id === unitId) continue;
        const withoutBC = new Map(withoutB);
        withoutBC.delete(C.id);
        for (const s3 of slotsExcept(target, s2)) {
          if (evals > MAX_EVALS) break;
          const evC = ev(withoutBC, C, s3, placementsIn.get(C.id)?.rooms);
          if (evC.level === 'hard') continue;
          const pm1 = place(withoutBC, C.id, s3, evC.rooms);
          const evB2 = ev(pm1, B, s2, placementsIn.get(B.id)?.rooms);
          if (evB2.level === 'hard') continue;
          const pm2 = place(pm1, B.id, s2, evB2.rooms);
          const evU = ev(pm2, unit, target, own?.rooms);
          if (evU.level === 'hard') continue;
          results.push(mk([stepOf(C.id, s3, evC.rooms), stepOf(B.id, s2, evB2.rooms), stepOf(unitId, target, evU.rooms)], evC.reasons.length + evB2.reasons.length + evU.reasons.length));
        }
      }
    } else {
      const [B1, B2] = blockers.map((b) => model.unitById.get(b)!);
      const without = new Map(base);
      without.delete(B1.id);
      without.delete(B2.id);
      const ok1 = slotsExcept(target).map((s) => ({ s, e: ev(without, B1, s, placementsIn.get(B1.id)?.rooms) })).filter((x) => x.e.level !== 'hard');
      const ok2 = slotsExcept(target).map((s) => ({ s, e: ev(without, B2, s, placementsIn.get(B2.id)?.rooms) })).filter((x) => x.e.level !== 'hard');
      for (const a of ok1) {
        for (const b of ok2) {
          if (evals > MAX_EVALS) break;
          const pm1 = place(without, B1.id, a.s, a.e.rooms);
          const evB2 = ev(pm1, B2, b.s, placementsIn.get(B2.id)?.rooms);
          if (evB2.level === 'hard') continue;
          const pm2 = place(pm1, B2.id, b.s, evB2.rooms);
          const evU = ev(pm2, unit, target, own?.rooms);
          if (evU.level === 'hard') continue;
          results.push(mk([stepOf(B1.id, a.s, a.e.rooms), stepOf(B2.id, b.s, evB2.rooms), stepOf(unitId, target, evU.rooms)], a.e.reasons.length + evB2.reasons.length + evU.reasons.length));
        }
      }
    }
  }

  results.sort((x, y) => x.steps.length - y.steps.length || x.softCount - y.softCount);
  const note = results.length === 0 ? 'Keine konfliktfreie Tauschkette mit bis zu drei Schritten gefunden.' : evals > MAX_EVALS ? 'Suche wurde begrenzt – weitere Ketten könnten existieren.' : undefined;
  return { suggestions: dedupe(results).slice(0, limit), note };

  function mk(steps: SwapStep[], softCount: number): SwapSuggestion {
    const parts = steps.map((st, i) => {
      const isLast = i === steps.length - 1;
      if (isLast && !st.from) return `${st.label} auf ${fmtSlot(st.to.day, st.to.period)} setzen`;
      return `${st.label} von ${st.from ? fmtSlot(st.from.day, st.from.period) : '–'} auf ${fmtSlot(st.to.day, st.to.period)}`;
    });
    return { steps, description: parts.join(', dann '), softCount };
  }
}

function dedupe(list: SwapSuggestion[]): SwapSuggestion[] {
  const seen = new Set<string>();
  return list.filter((s) => {
    const k = s.steps.map((st) => `${st.unitId}@${st.to.day}-${st.to.period}`).join('|');
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** Tauschvorschlag auf eine Platzierungsliste anwenden (ein Undo-Schritt). */
export function applySwap(placements: Placement[], suggestion: SwapSuggestion): Placement[] {
  const map = new Map(placements.map((p) => [p.unitId, p]));
  for (const st of suggestion.steps) {
    const prev = map.get(st.unitId);
    map.set(st.unitId, { unitId: st.unitId, day: st.to.day, period: st.to.period, rooms: st.rooms, pinned: prev?.pinned });
  }
  return [...map.values()];
}
