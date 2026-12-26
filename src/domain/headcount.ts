// Sammelangaben: Eine Klasse kann statt einer Namensliste nur Zahlen führen
// (Schüler gesamt, davon weiblich, evangelisch, …). Teilgruppen merken sich dann
// je Klasse eine Anzahl (`classCounts`) statt einzelner Schüler (`studentIds`).

import type { BaseClass, ClassHeadcount, ID, SchoolData, TeachingGroup } from './types';
import { TRACK_KEY } from './types';

/** Gruppen mit gleichem Schlüssel laufen in einer Schiene nacheinander (Kurse eines Zweigs), alle anderen gleichzeitig. */
export const laneKey = (g: TeachingGroup): string => (g.track ? `${g.track.name}|${g.track.part}` : g.id);

export const isSummary = (c?: BaseClass): c is BaseClass & { headcount: ClassHeadcount } => !!c?.headcount;

export const emptyHeadcount = (): ClassHeadcount => ({ total: 0, counts: {} });

/** Klassengröße, egal ob Namensliste oder Sammelangabe. */
export function classSize(data: SchoolData, cls: BaseClass): number {
  return isSummary(cls) ? cls.headcount.total : data.students.reduce((n, s) => n + Number(s.classId === cls.id), 0);
}

/** Anzahl je Merkmalswert – eingetragen (Sammelangabe) oder aus der Namensliste gezählt. */
export function valueCount(data: SchoolData, cls: BaseClass, attribute: string, value: string): number {
  // Zweig der ganzen Klasse: gilt für alle, ohne dass er je Schüler eingetragen ist
  if (attribute === TRACK_KEY && cls.track !== undefined) return cls.track === value ? classSize(data, cls) : 0;
  if (isSummary(cls)) return cls.headcount.counts[attribute]?.[value] ?? 0;
  return data.students.reduce((n, s) => n + Number(s.classId === cls.id && s.attributes[attribute] === value), 0);
}

/** Gesamtzahl minus Summe der Werte: > 0 = ohne Angabe, < 0 = zu viel verteilt. */
export function restCount(data: SchoolData, cls: BaseClass, attribute: string): number {
  const options = data.attributeDefs.find((a) => a.key === attribute)?.options ?? [];
  return classSize(data, cls) - options.reduce((n, o) => n + valueCount(data, cls, attribute, o), 0);
}

/** Namensliste einer Klasse zählen (für den Wechsel zur Sammelangabe). */
export function countList(data: SchoolData, classId: ID): ClassHeadcount {
  const out = emptyHeadcount();
  for (const s of data.students) {
    if (s.classId !== classId) continue;
    out.total++;
    for (const a of data.attributeDefs) {
      const v = s.attributes[a.key];
      if (!v) continue;
      const m = (out.counts[a.key] ??= {});
      m[v] = (m[v] ?? 0) + 1;
    }
  }
  return out;
}

/**
 * Klassen auf Sammelangabe umstellen: Zahlen aus der Namensliste übernehmen,
 * Kurszugehörigkeiten in Anzahlen umrechnen und die Namen löschen.
 */
export function toSummary(data: SchoolData, classIds: ID[]): SchoolData {
  const target = new Set(data.classes.filter((c) => classIds.includes(c.id) && !isSummary(c)).map((c) => c.id));
  if (!target.size) return data;
  const classOf = new Map(data.students.filter((s) => target.has(s.classId)).map((s) => [s.id, s.classId]));
  return {
    ...data,
    classes: data.classes.map((c) => (target.has(c.id) ? { ...c, headcount: countList(data, c.id) } : c)),
    students: data.students.filter((s) => !classOf.has(s.id)),
    groups: data.groups.map((g) => {
      if (!g.studentIds.some((id) => classOf.has(id))) return g;
      const classCounts = { ...g.classCounts };
      for (const id of g.studentIds) {
        const cid = classOf.get(id);
        if (cid) classCounts[cid] = (classCounts[cid] ?? 0) + 1;
      }
      return { ...g, studentIds: g.studentIds.filter((id) => !classOf.has(id)), classCounts };
    }),
  };
}

/** Zurück zur Namensliste: die Sammelzahlen der Klasse entfallen, die Liste startet leer. */
export function toList(data: SchoolData, classId: ID): SchoolData {
  return {
    ...data,
    classes: data.classes.map((c) => (c.id === classId ? { ...c, headcount: undefined } : c)),
    groups: data.groups.map((g) => withoutClass(g, classId)),
  };
}

/** Anzahlen einer Klasse aus einer Gruppe entfernen. */
export function withoutClass(g: TeachingGroup, classId: ID): TeachingGroup {
  if (!g.classCounts || !(classId in g.classCounts)) return g;
  const { [classId]: _removed, ...classCounts } = g.classCounts;
  return { ...g, classCounts };
}

/** Merkmalswert umbenennen, ohne dass Zahlen, Schülerdaten oder Zuweisungen verloren gehen. */
export function renameOption(data: SchoolData, attribute: string, from: string, to: string): Partial<SchoolData> {
  return {
    attributeDefs: data.attributeDefs.map((a) => (a.key === attribute ? { ...a, options: a.options.map((o) => (o === from ? to : o)) } : a)),
    classes: data.classes.map((c) => {
      const m = c.headcount?.counts[attribute];
      if (!c.headcount || !m || !(from in m)) return c;
      const { [from]: n, ...rest } = m;
      return { ...c, headcount: { ...c.headcount, counts: { ...c.headcount.counts, [attribute]: { ...rest, [to]: n } } } };
    }),
    students: data.students.map((s) => (s.attributes[attribute] === from ? { ...s, attributes: { ...s.attributes, [attribute]: to } } : s)),
    groups: data.groups.map((g) => (g.countSource?.attribute === attribute && g.countSource.value === from ? { ...g, countSource: { attribute, value: to } } : g)),
  };
}

export interface MemberPart {
  studentIds: ID[];
  classCounts: Record<ID, number>;
}

/** Schüler und Anzahlen gleichmäßig auf `parts` Gruppen verteilen. */
export function splitMembers(studentIds: ID[], classCounts: Record<ID, number>, parts: number): MemberPart[] {
  const out: MemberPart[] = Array.from({ length: Math.max(1, parts) }, () => ({ studentIds: [], classCounts: {} }));
  let i = 0;
  for (const id of studentIds) out[i++ % out.length].studentIds.push(id);
  for (const [cid, n] of Object.entries(classCounts)) {
    for (let k = 0; k < n; k++) {
      const part = out[i++ % out.length];
      part.classCounts[cid] = (part.classCounts[cid] ?? 0) + 1;
    }
  }
  return out;
}

/** Abweichungen: Zahlen der Klasse wurden geändert, nachdem die Teilgruppen gebildet waren. */
export function staleCounts(data: SchoolData): { classId: ID; value: string; groups: TeachingGroup[]; assigned: number; expected: number }[] {
  const subjects = new Map<string, TeachingGroup[]>();
  for (const g of data.groups) {
    if (g.classId || !g.countSource) continue;
    const key = `${g.countSource.attribute}|${g.countSource.value}|${g.subjectId}`;
    subjects.set(key, [...(subjects.get(key) ?? []), g]);
  }
  const out: ReturnType<typeof staleCounts> = [];
  for (const groups of subjects.values()) {
    const { attribute, value } = groups[0].countSource!;
    for (const cls of data.classes) {
      if (!isSummary(cls)) continue;
      const own = groups.filter((g) => (g.classCounts?.[cls.id] ?? 0) > 0);
      if (!own.length) continue;
      const assigned = own.reduce((n, g) => n + (g.classCounts?.[cls.id] ?? 0), 0);
      const expected = valueCount(data, cls, attribute, value);
      if (assigned !== expected) out.push({ classId: cls.id, value, groups: own, assigned, expected });
    }
  }
  return out;
}

/**
 * Mögliche Kombinationen von Teilgruppen in einer Klasse ohne Namensliste.
 * Wer welche Kurse kombiniert, ist unbekannt. Deshalb gilt jede denkbare Kombination
 * als möglich, und der Plan hält alle Kurse auseinander, die sich überschneiden könnten.
 * Alternativen (eine Schiene, dieselbe Fachfamilie, dasselbe Fach) besucht ein Schüler
 * nur einmal; Gruppen einer Schiene laufen ohnehin gleichzeitig und zählen als eine Wahl.
 */
export function possibleCombinations(data: SchoolData, cls: BaseClass): ID[][] {
  const total = cls.headcount?.total ?? 0;
  const family = new Map(data.subjects.map((s) => [s.id, s.family ?? s.id]));
  const bandOf = new Map(data.bands.flatMap((b) => b.groupIds.map((g) => [g, b.id] as const)));
  // Wahl → Möglichkeiten → Gruppen und Schülerzahl
  const sets = new Map<string, Map<string, { ids: ID[]; n: number }>>();
  for (const g of data.groups) {
    const n = g.classId || g.elective ? 0 : (g.classCounts?.[cls.id] ?? 0);
    if (n <= 0) continue;
    const band = bandOf.get(g.id);
    const key = g.track ? 'z' : band ? `b:${band}` : `f:${family.get(g.subjectId) ?? g.subjectId}`;
    // Ein Zweig besucht alle seine Kurse; in einer Schiene zählen gleich lange Gruppen als eine Möglichkeit.
    const option = g.track ? laneKey(g) : band ? `${g.weeklyHours}` : g.id;
    let set = sets.get(key);
    if (!set) sets.set(key, (set = new Map()));
    const entry = set.get(option) ?? { ids: [], n: 0 };
    entry.ids.push(g.id);
    entry.n = g.track ? Math.max(entry.n, n) : entry.n + n;
    set.set(option, entry);
  }
  const choices = [...sets.values()].map((set) => {
    const options = [...set.values()];
    const ids = options.map((o) => o.ids);
    return options.reduce((n, o) => n + o.n, 0) < total ? [...ids, []] : ids;
  });
  const size = choices.reduce((n, c) => n * c.length, 1);
  if (size <= 48) return choices.reduce<ID[][]>((acc, opts) => acc.flatMap((a) => opts.map((o) => [...a, ...o])), [[]]);
  // Sehr viele Wahlkurse: jedes Paar von Möglichkeiten genügt, um Überschneidungen zu erkennen.
  const combos = new Map<string, ID[]>();
  const add = (pick: number[]) => combos.set(pick.join(','), pick.flatMap((o, i) => choices[i][o]));
  const base = choices.map(() => 0);
  choices.forEach((a, i) =>
    a.forEach((_, x) =>
      choices.forEach((b, j) => {
        if (j > i) b.forEach((_o, y) => add(base.map((v, k) => (k === i ? x : k === j ? y : v))));
      }),
    ),
  );
  return [...combos.values()];
}
