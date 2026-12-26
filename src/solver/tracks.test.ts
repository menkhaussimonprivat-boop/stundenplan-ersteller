import { describe, expect, it } from 'vitest';
import { buildModel } from '../domain/model';
import { validatePlan } from '../domain/validate';
import { toSummary } from '../domain/headcount';
import { apply, demo, mixed, withElective } from '../domain/testSchools';
import type { SchoolData } from '../domain/types';
import { solve } from './solver';

/** Sucht, bis der Plan keine harten Verstöße mehr hat. */
async function plan(d: SchoolData) {
  let best = Infinity;
  const result = await solve(d, [], { timeLimitMs: 15000, mode: 'rebuild', seed: 3 }, { onProgress: (p) => (best = p.bestHard), shouldStop: () => best === 0 });
  const report = validatePlan(buildModel(d), result.placements);
  expect([report.hard, report.unplaced]).toEqual([0, 0]);
  return result.placements;
}

describe('Solver mit Zweigen und Wahlfächern', () => {
  it('plant gemischte Zweigklassen mit Namensliste', async () => {
    await plan(apply(mixed()));
  }, 30000);

  it('plant sie auch nur mit Schülerzahlen, passend für die echten Schüler dahinter', async () => {
    const list = mixed();
    const placements = await plan(apply(toSummary(list, demo.classes.map((c) => c.id))));
    expect(validatePlan(buildModel(apply(list)), placements).hard).toBe(0);
  }, 30000);

  it('findet Platz für ein Wahlfach mit Teilnehmern aus allen Klassen', async () => {
    await plan(withElective(false));
    await plan(withElective(true));
  }, 40000);
});
