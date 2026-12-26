import { describe, expect, it } from 'vitest';
import { buildModel } from './model';
import { checkBands, checkCurriculum, dataIssues } from './checks';
import { toSummary } from './headcount';
import { addTrack, classTracks, gradeTracks, planCourses, removeTrack, renameTrack, setGradeTrack, setTrackHours, trackMissing } from './tracks';
import { evaluateSlot } from './validate';
import { TRACK_KEY, type SchoolData } from './types';
import { apply, clone, demo, merge, mixed, withElective, withTracks } from './testSchools';

const errors = (d: SchoolData) => dataIssues(buildModel(d)).filter((i) => !/keine Lehrkraft/.test(i.text)).map((i) => i.text);
const cls = (d: SchoolData, id: string) => d.classes.find((c) => c.id === id)!;

describe('Zweige', () => {
  it('ändert nichts an einer Schule ohne Zweige', () => {
    const plan = planCourses(demo);
    expect([plan.added, plan.changed, plan.removed]).toEqual([[], [], []]);
    expect(plan.groups).toEqual(demo.groups);
    expect(plan.bands).toEqual(demo.bands);
  });

  it('verlangt einen Zweig je Klasse und legt vorher nichts Zweigabhängiges an', () => {
    const d = withTracks();
    expect(gradeTracks(d, 8)).toEqual(['Sprachlich', 'Naturwiss.']);
    expect(trackMissing(d, cls(d, 'c-8a'))).toBe(true);
    expect(trackMissing(d, cls(d, 'c-7a'))).toBe(false);
    const plan = planCourses(d);
    expect(plan.added.length + plan.removed.length).toBe(0);
    expect(errors(d).filter((t) => t.includes('Zweig fehlt')).length).toBe(2);
    expect(checkCurriculum(buildModel(d)).find((c) => c.classId === 'c-8a')).toMatchObject({ noTrack: true, missing: [], extra: [] });
  });

  it('gibt reinen Zweigklassen nur ihre Fächer', () => {
    const d = withTracks();
    cls(d, 'c-8a').track = 'Sprachlich';
    cls(d, 'c-8b').track = 'Naturwiss.';
    const plan = planCourses(d);
    expect(plan.added.map((g) => [g.classId, g.subjectId, g.weeklyHours])).toEqual([['c-8a', 'spa', 4], ['c-8b', 'prof', 2]]);
    expect(plan.removed.map((g) => g.id)).toEqual(['grp-c-8a-ch']);
    expect(plan.bands).toEqual(d.bands);
    const after = apply(d);
    expect(errors(after)).toEqual([]);
    expect(planCourses(after)).toMatchObject({ added: [], changed: [], removed: [] });
  });

  it('passt abweichende Stunden an, zum Beispiel mehr Englisch', () => {
    let d = withTracks();
    d = merge(d, setTrackHours(d, 8, 'Sprachlich', 'en', 4));
    d = clone(d);
    cls(d, 'c-8a').track = 'Sprachlich';
    cls(d, 'c-8b').track = '';
    const plan = planCourses(d);
    expect(plan.changed.map((g) => [g.id, g.weeklyHours])).toEqual([['grp-c-8a-en', 4]]);
    expect(plan.changed[0].teacherIds).toEqual(d.groups.find((g) => g.id === 'grp-c-8a-en')!.teacherIds);
    // „ohne Zweig“: nur die Stunden für alle
    expect(plan.added.every((g) => g.classId === 'c-8a')).toBe(true);
    expect(errors(apply(d))).toEqual([]);
  });

  for (const summary of [false, true]) {
    it(`koppelt gemischte Klassen in einer Schiene (${summary ? 'nur Zahlen' : 'Namensliste'})`, () => {
      const raw = mixed();
      const before = summary ? toSummary(raw, raw.classes.map((c) => c.id)) : raw;
      const plan = planCourses(before);
      expect(plan.removed.map((g) => g.id).sort()).toEqual(['grp-c-8a-ch', 'grp-c-8b-ch']);
      expect(plan.added.map((g) => g.name).sort()).toEqual(['Chemie Jg8 Naturwiss.', 'Profilstunden Jg8 Naturwiss.', 'Spanisch Jg8 Sprachlich']);
      const d = { ...before, groups: plan.groups, bands: plan.bands };
      const model = buildModel(d);
      const units = model.units.filter((u) => u.bandId === 'band-zweig-8');
      // Chemie braucht Doppelstunden: 2 h Spanisch neben 2 h Chemie, danach 2 × Spanisch neben Profil
      expect(units.map((u) => [u.length, u.groupIds.map((g) => model.groupById.get(g)!.subjectId).sort()])).toEqual([[2, ['ch', 'spa']], [1, ['prof', 'spa']], [1, ['prof', 'spa']]]);
      expect(checkBands(model).find((b) => b.bandId === 'band-zweig-8')).toMatchObject({ hoursMismatch: false, unassigned: [], over: [], double: [] });
      expect(errors(d)).toEqual([]);
      expect(planCourses(d)).toMatchObject({ added: [], changed: [], removed: [] });
    });
  }

  it('prüft jeden Zweig einer gemischten Klasse für sich', () => {
    const d = apply(mixed());
    d.groups = d.groups.filter((g) => g.subjectId !== 'prof');
    const check = checkCurriculum(buildModel(d)).find((c) => c.classId === 'c-8a')!;
    expect(check.missing.map((l) => [l.label, l.actual, l.required])).toEqual([['Profilstunden (Naturwiss.)', 0, 2]]);
    expect(check.extra).toEqual([]);
  });

  it('teilt große Zweige und lässt jeden Teil als feste Gruppe zusammen', () => {
    const d = toSummary(withTracks(), demo.classes.map((c) => c.id));
    for (const c of d.classes) {
      if (c.grade !== 8) continue;
      c.mixedTracks = true;
      c.headcount = { total: 30, counts: { ...c.headcount!.counts, [TRACK_KEY]: { Sprachlich: 25, 'Naturwiss.': 5 } } };
    }
    const after = apply(d);
    const model = buildModel(after);
    const spanish = after.groups.filter((g) => g.subjectId === 'spa');
    expect(spanish.map((g) => [g.name, model.groupSize.get(g.id)])).toEqual([['Spanisch Jg8 Sprachlich A', 25], ['Spanisch Jg8 Sprachlich B', 25]]);
    expect(model.units.filter((u) => u.bandId === 'band-zweig-8').every((u) => u.groupIds.length === 3)).toBe(true);
    expect(checkBands(model).find((b) => b.bandId === 'band-zweig-8')).toMatchObject({ unassigned: [], over: [] });
  });

  it('behält Lehrkräfte bei geänderten Zahlen und räumt auf, wenn eine Klasse rein wird', () => {
    const d = apply(toSummary(mixed(), demo.classes.map((c) => c.id)));
    d.groups.find((g) => g.subjectId === 'spa')!.teacherIds = ['t-01'];
    const a = cls(d, 'c-8a').headcount!;
    a.counts[TRACK_KEY].Sprachlich += 1;
    a.counts[TRACK_KEY]['Naturwiss.'] -= 1;
    expect(errors(d).some((t) => t.includes('erneut „Anlegen“'))).toBe(true);
    const plan = planCourses(d);
    expect([plan.added.length, plan.changed.length, plan.removed.length]).toEqual([0, 3, 0]);
    expect(plan.changed.find((g) => g.subjectId === 'spa')!.teacherIds).toEqual(['t-01']);
    cls(d, 'c-8a').track = 'Sprachlich';
    cls(d, 'c-8b').track = 'Naturwiss.';
    const pure = apply(d);
    expect(pure.groups.some((g) => g.track)).toBe(false);
    expect(pure.bands.some((b) => b.id === 'band-zweig-8')).toBe(false);
    expect(errors(pure)).toEqual([]);
  });

  it('legt eine Sprache, die der ganze Zweig hat, auch als Teilgruppenfach an', () => {
    let d = withTracks();
    d.subjects.find((s) => s.id === 'spa')!.groupMode = 'subgroup';
    d = merge(d, setTrackHours(d, 8, 'Sprachlich', 'fr', 3)); // Latein oder Französisch bleibt eine Wahl
    d = clone(d);
    cls(d, 'c-8a').track = 'Sprachlich';
    cls(d, 'c-8b').track = 'Naturwiss.';
    expect(planCourses(d).added.map((g) => g.id).sort()).toEqual(['grp-c-8a-spa', 'grp-c-8b-prof']);
  });

  for (const summary of [false, true]) {
    it(`warnt nicht bei Schülern, deren Zweig keine 2. Fremdsprache hat (${summary ? 'nur Zahlen' : 'Namensliste'})`, () => {
      let d = clone(demo);
      for (const t of ['Mit Latein/Französisch', 'Ohne']) {
        d = merge(d, addTrack(d, t));
        d = merge(d, setGradeTrack(d, 8, t, true));
      }
      for (const s of ['la', 'fr']) d = merge(d, setTrackHours(d, 8, 'Ohne', s, 0));
      d = clone(d);
      const eighth = d.students.filter((s) => s.classId.startsWith('c-8'));
      const without = new Set(eighth.filter((_, i) => i % 6 === 0).map((s) => s.id));
      for (const s of eighth) s.attributes.zweig = without.has(s.id) ? 'Ohne' : 'Mit Latein/Französisch';
      for (const g of d.groups) if (['la', 'fr'].includes(g.subjectId)) g.studentIds = g.studentIds.filter((id) => !without.has(id));
      if (summary) d = toSummary(d, ['c-8a', 'c-8b']);
      const check = (data: SchoolData) => ({
        lines: checkCurriculum(buildModel(data)).filter((c) => c.classId.startsWith('c-8')).flatMap((c) => [...c.missing, ...c.extra]),
        open: checkBands(buildModel(data)).find((b) => b.bandId === 'band-wp-8')!.unassigned.reduce((n, u) => n + u.count, 0),
      });
      expect(check(d)).toEqual({ lines: [], open: 0 });
      // Fehlt jemand aus dem Zweig mit Fremdsprache, bleibt die Warnung
      const la = d.groups.find((g) => g.bandId === 'band-wp-8' && g.subjectId === 'la')!;
      if (summary) la.classCounts = { ...la.classCounts, 'c-8a': la.classCounts!['c-8a'] - 1 };
      else la.studentIds = la.studentIds.slice(1);
      expect(check(d).open).toBe(1);
    });
  }

  it('benennt Zweige ohne Verlust um und löscht sie rückstandsfrei', () => {
    const d = apply(toSummary(mixed(), demo.classes.map((c) => c.id)));
    const n = classTracks(d, cls(d, 'c-8a')).find((t) => t.name === 'Sprachlich')!.count;
    const renamed = merge(d, renameTrack(d, 'Sprachlich', 'SG'));
    expect(classTracks(renamed, cls(renamed, 'c-8a')).find((t) => t.name === 'SG')!.count).toBe(n);
    expect(renamed.groups.some((g) => g.name === 'Spanisch Jg8 SG')).toBe(true);
    expect(planCourses(renamed)).toMatchObject({ added: [], changed: [], removed: [] });
    let gone = merge(renamed, removeTrack(renamed, 'SG'));
    gone = merge(gone, removeTrack(gone, 'Naturwiss.'));
    expect(gone.attributeDefs.some((a) => a.key === TRACK_KEY)).toBe(false);
    const after = apply(gone);
    expect(after.groups.some((g) => g.track)).toBe(false);
    expect(errors(after)).toEqual([]);
  });
});

describe('Schienen mit ungleichen Stunden', () => {
  it('plant jede Gruppe nur so lange, wie sie Stunden hat', () => {
    const d = clone(demo);
    for (const g of d.groups) if (g.id.startsWith('grp-wp-8-la')) g.weeklyHours = 3;
    const model = buildModel(d);
    const units = model.units.filter((u) => u.bandId === 'band-wp-8');
    expect(units.map((u) => u.groupIds.some((g) => g.startsWith('grp-wp-8-la')))).toEqual([true, true, true, false]);
    expect(checkBands(model).find((b) => b.bandId === 'band-wp-8')!.hoursMismatch).toBe(true);
  });
});

describe('Wahlfächer', () => {
  it('zählt nicht zum Soll und nutzt die eingetragene Teilnehmerzahl', () => {
    const d = withElective(true);
    const model = buildModel(d);
    expect(model.groupSize.get('chor')).toBe(30);
    expect(model.groupClasses.get('chor')!.length).toBe(d.classes.length);
    expect(checkCurriculum(model).every((c) => !c.extra.length && !c.missing.length)).toBe(true);
    expect(errors(d)).toEqual([]);
    d.groups.at(-1)!.elective = { grades: [], size: 0 };
    expect(errors(d)).toEqual(['Wahlfach Chor: kein Jahrgang gewählt']);
  });

  it('überschneidet sich nie mit Pflichtunterricht, darf aber Wartezeit haben', () => {
    const model = buildModel(withElective(false));
    const chor = model.units.find((u) => u.groupIds[0] === 'chor')!;
    const mathe = model.units.find((u) => u.groupIds[0] === 'grp-c-5a-ma')!;
    const at = (period: number) => new Map([[mathe.id, { unitId: mathe.id, day: 0, period, rooms: { 'grp-c-5a-ma': 'r-5a' } }]]);
    expect(evaluateSlot(model, at(7), chor, 0, 7).reasons.map((r) => r.rule)).toContain('HC-02');
    const wait = evaluateSlot(model, at(4), chor, 0, 7, { remainingByClass: new Map() });
    expect(wait.reasons.map((r) => r.rule)).toEqual(['SC-07']);
    expect(wait.level).toBe('soft');
  });
});
