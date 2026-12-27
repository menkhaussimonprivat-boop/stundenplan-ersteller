import { describe, expect, it } from 'vitest';
import { createDemoSchool } from '../domain/demo';
import { buildModel } from '../domain/model';
import { validatePlan } from '../domain/validate';
import { toSummary } from '../domain/headcount';
import { solve } from './solver';

describe('Solver', () => {
  it('platziert die Beispielschule ohne harte Verstöße', async () => {
    const data = createDemoSchool();
    const model = buildModel(data);
    const result = await solve(data, [], { timeLimitMs: 6000, mode: 'rebuild', seed: 3 });
    const report = validatePlan(model, result.placements);
    expect(result.placements.length).toBe(model.units.length);
    expect(report.hard).toBe(0);
    expect(report.unplaced).toBe(0);
  }, 30000);

  it('plant auch ohne Namen, nur mit Schülerzahlen je Klasse', async () => {
    const demo = createDemoSchool();
    const data = toSummary(demo, demo.classes.map((c) => c.id));
    expect(data.students).toEqual([]);
    const model = buildModel(data);
    const result = await solve(data, [], { timeLimitMs: 6000, mode: 'rebuild', seed: 3 });
    const report = validatePlan(model, result.placements);
    expect(report.hard).toBe(0);
    expect(report.unplaced).toBe(0);
    // Der Plan passt auch für die echten Schüler dahinter
    expect(validatePlan(buildModel(demo), result.placements).hard).toBe(0);
  }, 30000);

  it('respektiert fixierte Stunden und behält sie am Platz', async () => {
    const data = createDemoSchool();
    const model = buildModel(data);
    const unit = model.units.find((u) => u.groupIds[0] === 'grp-c-5a-ma')!;
    const pinned = { unitId: unit.id, day: 2, period: 4, rooms: { 'grp-c-5a-ma': 'r-5a' }, pinned: true };
    const result = await solve(data, [pinned], { timeLimitMs: 3000, mode: 'rebuild', seed: 5 });
    const placed = result.placements.find((p) => p.unitId === unit.id)!;
    expect(placed.day).toBe(2);
    expect(placed.period).toBe(4);
    expect(placed.pinned).toBe(true);
  }, 30000);

  it('plant um gesperrte Hallenzeiten herum, auch bei vorhandenem Plan', async () => {
    const data = createDemoSchool();
    const before = await solve(data, [], { timeLimitMs: 3000, mode: 'rebuild', seed: 3 });
    // Montag und Dienstagvormittag nutzt eine andere Schule alle Hallen
    for (const r of data.rooms) {
      if (r.type !== 'sport') continue;
      r.availability = {};
      for (const p of data.grid.periods) r.availability[`0-${p.index}`] = 'blocked';
      for (let p = 1; p <= 4; p++) r.availability[`1-${p}`] = 'blocked';
    }
    const model = buildModel(data);
    expect(validatePlan(model, before.placements).byRule['HC-08']).toBeGreaterThan(0);
    for (const mode of ['rebuild', 'keep'] as const) {
      const result = await solve(data, before.placements, { timeLimitMs: 8000, mode, seed: 3 });
      const report = validatePlan(model, result.placements);
      expect(report.hard).toBe(0);
      expect(report.unplaced).toBe(0);
    }
  }, 40000);

  it('legt bei unerfüllbaren Sperren die Einheit ins Backlog statt sie zu erzwingen', async () => {
    const data = createDemoSchool();
    const group = data.groups.find((g) => g.id === 'grp-c-5a-ma')!;
    const teacher = data.teachers.find((t) => t.id === group.teacherIds[0])!;
    // Lehrkraft komplett sperren
    for (const d of data.grid.days) for (const p of data.grid.periods) teacher.availability[`${d}-${p.index}`] = 'blocked';
    const model = buildModel(data);
    const result = await solve(data, [], { timeLimitMs: 2500, mode: 'rebuild', seed: 1 });
    const report = validatePlan(model, result.placements);
    expect(report.byRule['HC-05'] ?? 0).toBe(0);
    expect(report.unplaced).toBeGreaterThan(0);
  }, 30000);
});
