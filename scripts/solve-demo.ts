// Löst die Demo-Schule und schreibt den Plan nach src/domain/demo-plan.json.
// Aufruf: npm run solve:demo [-- <Sekunden>]
import { writeFileSync } from 'node:fs';
import { createDemoSchool } from '../src/domain/demo';
import { buildModel } from '../src/domain/model';
import { validatePlan } from '../src/domain/validate';
import { dataIssues } from '../src/domain/checks';
import { solve } from '../src/solver/solver';

const seconds = Number(process.argv[2] ?? 20);
const data = createDemoSchool();
const model = buildModel(data);
console.log(`Schule: ${data.settings.schoolName}`);
console.log(`Klassen ${data.classes.length}, Schüler ${data.students.length}, Lehrkräfte ${data.teachers.length}, Räume ${data.rooms.length}, Gruppen ${data.groups.length}, Schienen ${data.bands.length}`);
console.log(`Einheiten: ${model.units.length} (${model.units.reduce((a, u) => a + u.length, 0)} Stunden), Profile: ${model.profiles.length}`);
const issues = dataIssues(model);
for (const i of issues) console.log(`  [${i.level}] ${i.area}: ${i.text}`);

const t0 = Date.now();
const result = await solve(data, [], { timeLimitMs: seconds * 1000, mode: 'rebuild', seed: 7 }, {
  onProgress: (p) => {
    if (p.phase === 'improve' || p.phase === 'done') process.stdout.write(`\r${p.phase} it=${p.iterations} hard=${p.hardClash}+${p.hardGap} soft=${p.soft.toFixed(0)} best=${p.bestHard}/${p.bestSoft.toFixed(0)} ${(p.elapsedMs / 1000).toFixed(1)}s   `);
  },
});
console.log(`\nFertig nach ${((Date.now() - t0) / 1000).toFixed(1)}s`);
const report = validatePlan(model, result.placements);
console.log(`Platziert ${report.placed}/${model.units.length}, hart ${report.hard}, weich ${report.soft}`);
console.log('Nach Regel:', report.byRule);
for (const v of report.violations.filter((x) => x.level === 'hard').slice(0, 15)) console.log(`  HART ${v.rule}: ${v.text}`);
writeFileSync(new URL('../src/domain/demo-plan.json', import.meta.url), JSON.stringify(result.placements));
console.log('demo-plan.json geschrieben');
