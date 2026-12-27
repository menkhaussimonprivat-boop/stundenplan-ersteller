import { describe, expect, it } from 'vitest';
import { createDemoSchool } from './demo';
import { buildModel } from './model';
import { evaluateSlot, toPlacementMap, validatePlan, countGaps } from './validate';
import { suggestSwaps } from './swaps';
import { checkBands, checkCurriculum, dataIssues } from './checks';
import type { Placement } from './types';

const data = createDemoSchool();
const model = buildModel(data);

describe('Modell', () => {
  it('leitet Einheiten mit Doppelstunden und Schienen ab', () => {
    const sport5a = model.units.filter((u) => u.groupIds.includes('grp-c-5a-sp'));
    expect(sport5a.map((u) => u.length).sort()).toEqual([1, 2]); // 3 h Sport = Doppel + Einzel
    const band = model.units.filter((u) => u.bandId === 'band-rel-7');
    expect(band.length).toBe(2); // 2 h Religion → zwei Schienen-Einheiten
    expect(band[0].groupIds.length).toBeGreaterThanOrEqual(3);
  });
  it('bildet Schülerprofile je Klasse', () => {
    const p7a = model.profilesByClass.get('c-7a')!;
    expect(p7a.length).toBeGreaterThan(1);
    expect(p7a.reduce((a, p) => a + p.studentCount, 0)).toBe(data.students.filter((s) => s.classId === 'c-7a').length);
  });
  it('Stammdaten der Beispielschule sind konsistent', () => {
    expect(dataIssues(model).filter((i) => i.level === 'error')).toEqual([]);
    expect(checkCurriculum(model).every((c) => c.missing.length === 0)).toBe(true);
    expect(checkBands(model).every((b) => b.unassigned.length === 0 && b.double.length === 0 && !b.hoursMismatch)).toBe(true);
  });
});

describe('Regelwerk', () => {
  it('zählt Hohlstunden', () => {
    expect(countGaps([1, 2, 3])).toBe(0);
    expect(countGaps([1, 3])).toBe(1);
    expect(countGaps([2, 5, 6])).toBe(2);
    expect(countGaps([])).toBe(0);
  });
  it('erkennt Lehrer-Doppelbelegung (HC-01) und Schüler-Doppelbelegung (HC-02)', () => {
    const mathe = model.units.find((u) => u.groupIds[0] === 'grp-c-5a-ma')!;
    const deutsch = model.units.find((u) => u.groupIds[0] === 'grp-c-5a-de')!;
    const placements = toPlacementMap([{ unitId: mathe.id, day: 0, period: 1, rooms: { 'grp-c-5a-ma': 'r-5a' } }]);
    const ev = evaluateSlot(model, placements, deutsch, 0, 1);
    expect(ev.level).toBe('hard');
    expect(ev.reasons.some((r) => r.rule === 'HC-02')).toBe(true);
    // gleiche Lehrkraft in anderer Klasse
    const teacher = model.groupById.get('grp-c-5a-ma')!.teacherIds[0];
    const other = model.units.find((u) => (model.unitTeachers.get(u.id) ?? []).includes(teacher) && !u.groupIds.includes('grp-c-5a-ma'))!;
    const ev2 = evaluateSlot(model, placements, other, 0, 1);
    expect(ev2.reasons.some((r) => r.rule === 'HC-01')).toBe(true);
  });
  it('weist Räume nach Typ zu und meldet fehlende Fachräume (HC-03/04)', () => {
    const sport = model.units.find((u) => u.groupIds[0] === 'grp-c-5a-sp' && u.length === 2)!;
    const ev = evaluateSlot(model, new Map(), sport, 0, 1);
    expect(ev.level).not.toBe('hard');
    expect(model.roomById.get(ev.rooms['grp-c-5a-sp'])?.type).toBe('sport');
    // alle Sporthallen belegen
    const occupied: Placement[] = [];
    let n = 0;
    for (const u of model.units) {
      const g = model.groupById.get(u.groupIds[0])!;
      if (model.subjectById.get(g.subjectId)?.roomType === 'sport' && u.id !== sport.id && u.length === 2 && n < 4) {
        occupied.push({ unitId: u.id, day: 0, period: 1, rooms: { [g.id]: n < 3 ? 'r-sp1' : 'r-sp2' } });
        n++;
      }
    }
    const ev2 = evaluateSlot(model, toPlacementMap(occupied), sport, 0, 1);
    expect(ev2.reasons.some((r) => r.rule === 'HC-03')).toBe(true);
  });
  it('markiert Sperrzeiten als hart und Wunschfrei als weich (HC-05)', () => {
    const unit = model.units.find((u) => (model.unitTeachers.get(u.id) ?? []).length === 1)!;
    const tid = model.unitTeachers.get(unit.id)![0];
    const t = model.teacherById.get(tid)!;
    const key = '0-1';
    const orig = t.availability[key];
    t.availability[key] = 'blocked';
    expect(evaluateSlot(model, new Map(), unit, 0, 1).reasons.some((r) => r.rule === 'HC-05' && r.level === 'hard')).toBe(true);
    t.availability[key] = 'preferred_free';
    expect(evaluateSlot(model, new Map(), unit, 0, 1).reasons.some((r) => r.rule === 'PRF' && r.level === 'soft')).toBe(true);
    if (orig) t.availability[key] = orig;
    else delete t.availability[key];
  });
  it('beachtet Raum-Sperrzeiten (HC-08), ohne Eintrag ist jeder Raum verfügbar', () => {
    const d = createDemoSchool();
    const m = buildModel(d);
    const sport = m.units.find((u) => u.groupIds[0] === 'grp-c-5a-sp' && u.length === 2)!;
    const halls = d.rooms.filter((r) => r.type === 'sport');
    expect(halls.length).toBeGreaterThan(1);
    const first = evaluateSlot(m, new Map(), sport, 0, 1).rooms['grp-c-5a-sp'];
    // eine Halle in der 2. Stunde gesperrt: die Doppelstunde weicht in eine andere aus
    m.roomById.get(first)!.availability = { '0-2': 'blocked' };
    const other = evaluateSlot(m, new Map(), sport, 0, 1);
    expect(other.level).not.toBe('hard');
    expect(other.rooms['grp-c-5a-sp']).not.toBe(first);
    // alle Hallen gesperrt
    for (const r of halls) r.availability = { '0-2': 'blocked' };
    const ev = evaluateSlot(m, new Map(), sport, 0, 1);
    expect(ev.reasons.some((r) => r.rule === 'HC-08' && r.level === 'hard')).toBe(true);
    expect(suggestSwaps(m, new Map(), sport.id, { day: 0, period: 1 }).note).toContain('gesperrt');
    expect(evaluateSlot(m, new Map(), sport, 0, 3).level).not.toBe('hard');
    // bereits platzierte Stunde wird in der Prüfung gemeldet
    const report = validatePlan(m, [{ unitId: sport.id, day: 0, period: 1, rooms: { 'grp-c-5a-sp': first } }]);
    expect(report.byRule['HC-08']).toBe(1);
  });
  it('meldet, wenn die Sperrzeiten zu wenig Hallenzeit übrig lassen', () => {
    const d = createDemoSchool();
    for (const r of d.rooms) if (r.type === 'sport') for (const day of d.grid.days) for (const p of d.grid.periods) if (day > 0 || p.index > 2) (r.availability ??= {})[`${day}-${p.index}`] = 'blocked';
    expect(dataIssues(buildModel(d)).some((i) => i.area === 'Raum' && i.text.includes('Sperrzeiten'))).toBe(true);
  });
  it('erkennt Hohlstunden (HC-07) bei vollständiger Klasse als hart', () => {
    const mathe = model.units.find((u) => u.groupIds[0] === 'grp-c-5a-ma')!;
    const deutsch = model.units.find((u) => u.groupIds[0] === 'grp-c-5a-de')!;
    const placements = toPlacementMap([{ unitId: mathe.id, day: 0, period: 1, rooms: { 'grp-c-5a-ma': 'r-5a' } }]);
    const remaining = new Map(model.data.classes.map((c) => [c.id, 0]));
    const ev = evaluateSlot(model, placements, deutsch, 0, 3, { remainingByClass: remaining });
    expect(ev.reasons.some((r) => r.rule === 'HC-07' && r.level === 'hard')).toBe(true);
    const evSoft = evaluateSlot(model, placements, deutsch, 0, 3);
    expect(evSoft.reasons.some((r) => r.rule === 'HC-07' && r.level === 'soft')).toBe(true);
  });
  it('validatePlan meldet Verstöße eines absichtlich kaputten Plans', () => {
    const mathe = model.units.find((u) => u.groupIds[0] === 'grp-c-5a-ma')!;
    const deutsch = model.units.find((u) => u.groupIds[0] === 'grp-c-5a-de')!;
    const report = validatePlan(model, [
      { unitId: mathe.id, day: 0, period: 1, rooms: { 'grp-c-5a-ma': 'r-5a' } },
      { unitId: deutsch.id, day: 0, period: 1, rooms: { 'grp-c-5a-de': 'r-5a' } },
    ]);
    expect(report.hard).toBeGreaterThan(0);
    expect(report.byRule['HC-02']).toBe(1);
    expect(report.byRule['HC-03']).toBe(1); // Raum doppelt belegt
    expect(report.unplaced).toBe(model.units.length - 2);
  });
});

describe('Ringtausch-Assistent', () => {
  it('findet eine 2er-Kette, wenn genau eine Einheit blockiert', () => {
    const mathe = model.units.find((u) => u.groupIds[0] === 'grp-c-5a-ma')!;
    const deutsch = model.units.find((u) => u.groupIds[0] === 'grp-c-5a-de')!;
    const placements = toPlacementMap([{ unitId: mathe.id, day: 0, period: 1, rooms: { 'grp-c-5a-ma': 'r-5a' } }]);
    const res = suggestSwaps(model, placements, deutsch.id, { day: 0, period: 1 });
    expect(res.suggestions.length).toBeGreaterThan(0);
    expect(res.suggestions[0].steps.length).toBe(2);
    expect(res.suggestions[0].steps[0].unitId).toBe(mathe.id);
    expect(res.suggestions[0].steps[1].unitId).toBe(deutsch.id);
  });
});
