import { describe, expect, it } from 'vitest';
import { createDemoSchool } from './demo';
import { buildModel } from './model';
import { checkBands, checkCurriculum, dataIssues } from './checks';
import { evaluateSlot, toPlacementMap } from './validate';
import { possibleCombinations, renameOption, restCount, splitMembers, toList, toSummary, valueCount } from './headcount';
import { setupSteps } from './setup';
import { emptySchool, type SchoolData } from './types';

const demo = createDemoSchool();
const all = demo.classes.map((c) => c.id);
const clone = (d: SchoolData): SchoolData => JSON.parse(JSON.stringify(d));

describe('Sammelangaben', () => {
  it('übernimmt Zahlen und Gruppengrößen und löscht alle Namen', () => {
    const data = toSummary(demo, all);
    expect(data.students).toEqual([]);
    expect(data.groups.every((g) => g.studentIds.length === 0)).toBe(true);
    const before = buildModel(demo);
    const after = buildModel(data);
    for (const g of data.groups) {
      expect(after.groupSize.get(g.id)).toBe(before.groupSize.get(g.id));
      expect([...after.groupClasses.get(g.id)!].sort()).toEqual([...before.groupClasses.get(g.id)!].sort());
    }
    const kath = (d: SchoolData) => valueCount(d, d.classes[0], 'religion', 'katholisch');
    expect(kath(data)).toBe(kath(demo));
    expect(dataIssues(after)).toEqual(dataIssues(before));
    expect(checkCurriculum(after).every((c) => !c.missing.length)).toBe(true);
  });

  it('mischt Klassen mit Zahlen und Klassen mit Namensliste in einer Schiene', () => {
    const model = buildModel(toSummary(demo, ['c-7a']));
    expect(model.data.students.some((s) => s.classId === 'c-7a')).toBe(false);
    expect(model.data.students.some((s) => s.classId === 'c-7b')).toBe(true);
    expect(checkBands(model).every((b) => !b.unassigned.length && !b.over.length)).toBe(true);
  });

  it('meldet fehlende und zu viele Plätze sowie nachträglich geänderte Zahlen', () => {
    const data = clone(toSummary(demo, all));
    const cls = data.classes.find((c) => c.id === 'c-7a')!;
    cls.headcount!.total += 2;
    expect(checkBands(buildModel(data)).find((b) => b.bandId === 'band-rel-7')!.unassigned).toEqual([{ classId: 'c-7a', count: 2, students: [] }]);
    cls.headcount!.total -= 5;
    expect(checkBands(buildModel(data)).find((b) => b.bandId === 'band-rel-7')!.over).toEqual([{ classId: 'c-7a', count: 3 }]);
    expect(restCount(data, cls, 'religion')).toBe(-3);
    expect(dataIssues(buildModel(data)).some((i) => i.area === 'Klasse' && i.level === 'error')).toBe(true);
    const g = data.groups.find((x) => x.id === 'grp-wp-7-la')!;
    g.countSource = { attribute: 'wahlpflicht', value: 'Latein' };
    const stale = () => dataIssues(buildModel(data)).some((i) => i.text.includes('neu zuweisen'));
    expect(stale()).toBe(false);
    cls.headcount!.counts.wahlpflicht.Latein += 1;
    expect(stale()).toBe(true);
  });

  it('hält Kurse auseinander, die sich überschneiden könnten, aber nicht Alternativen', () => {
    const data = clone(toSummary(demo, all));
    const add = (id: string, subjectId: string, n: number) =>
      data.groups.push({ id, name: id, subjectId, teacherIds: [], weeklyHours: 1, studentIds: [], classCounts: { 'c-5a': n } });
    add('foerder-de', 'de', 4);
    add('foerder-ma-1', 'ma', 3);
    add('foerder-ma-2', 'ma', 3);
    const combos = possibleCombinations(data, data.classes.find((c) => c.id === 'c-5a')!);
    const together = (a: string, b: string) => combos.some((c) => c.includes(a) && c.includes(b));
    expect(together('foerder-de', 'foerder-ma-1')).toBe(true);
    expect(together('foerder-ma-1', 'foerder-ma-2')).toBe(false);
    expect(combos.some((c) => !c.some((g) => g.startsWith('foerder')))).toBe(true);
    const model = buildModel(data);
    const placed = toPlacementMap([{ unitId: 'g:foerder-ma-1:0', day: 0, period: 1, rooms: {} }]);
    const rules = (id: string) => evaluateSlot(model, placed, model.unitById.get(id)!, 0, 1).reasons.map((r) => r.rule);
    expect(rules('g:foerder-de:0')).toContain('HC-02');
    expect(rules('g:foerder-ma-2:0')).not.toContain('HC-02');
  });

  it('deckt bei sehr vielen Wahlkursen jedes Kurspaar ab', () => {
    const data = clone(toSummary(demo, all));
    const ids = Array.from({ length: 9 }, (_, i) => `wahl-${i}`);
    ids.forEach((id, i) => {
      data.subjects.push({ ...data.subjects[0], id: `x${i}`, family: undefined });
      data.groups.push({ id, name: id, subjectId: `x${i}`, teacherIds: [], weeklyHours: 1, studentIds: [], classCounts: { 'c-5a': 2 } });
    });
    const combos = possibleCombinations(data, data.classes.find((c) => c.id === 'c-5a')!);
    expect(combos.length).toBeLessThan(200);
    for (const a of ids) for (const b of ids) expect(combos.some((c) => c.includes(a) && c.includes(b))).toBe(true);
  });

  it('teilt gleichmäßig auf, benennt Werte ohne Verlust um und stellt auf Liste zurück', () => {
    const parts = splitMembers(['a', 'b', 'c'], { x: 10, y: 8 }, 2);
    const size = (p: (typeof parts)[number]) => p.studentIds.length + Object.values(p.classCounts).reduce((n, c) => n + c, 0);
    expect(parts.map(size)).toEqual([11, 10]);
    const data = toSummary(demo, all);
    const n = data.classes[0].headcount!.counts.religion.ethik;
    const renamed = { ...data, ...renameOption(data, 'religion', 'ethik', 'Ethik') };
    expect(renamed.classes[0].headcount!.counts.religion.Ethik).toBe(n);
    const back = toList(data, 'c-7a');
    expect(back.classes.find((c) => c.id === 'c-7a')!.headcount).toBeUndefined();
    expect(back.groups.some((g) => g.classCounts?.['c-7a'])).toBe(false);
  });
});

describe('Einrichtung', () => {
  it('zeigt die Beispielschule als vollständig und eine leere Schule als offen', () => {
    const model = buildModel(demo);
    expect(setupSteps(model, model.units.length).filter((s) => s.id !== 'wahlfaecher').every((s) => s.state === 'done')).toBe(true);
    const empty = setupSteps(buildModel(emptySchool()), 0);
    expect(empty.find((s) => s.id === 'faecher')!.state).toBe('open');
    expect(empty.find((s) => s.id === 'plan')!.state).toBe('open');
  });
});
