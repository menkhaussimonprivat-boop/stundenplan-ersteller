// Einrichtung einer eigenen Schule: Reihenfolge, was eingetragen werden muss,
// was die App daraus berechnet, und wie weit jeder Schritt ist.

import type { PlanModel } from './model';
import { checkCurriculum, checkBands } from './checks';
import { classSize, isSummary, restCount } from './headcount';
import { planCourses, trackMissing } from './tracks';

export const DEMO_SCHOOL_NAME = 'Gymnasium am Stadtpark';

export type StepPhase = 'input' | 'generate' | 'calc';
export type StepTarget =
  | { page: 'master'; tab: 'zeitraster' | 'faecher' | 'lehrkraefte' | 'raeume' | 'klassen' | 'schueler' | 'stundentafel' | 'wahlfaecher' }
  | { page: 'groups'; tab: 'gruppen' | 'teilgruppen' | 'schienen' }
  | { page: 'solver' };

export interface SetupStep {
  id: string;
  phase: StepPhase;
  title: string;
  /** Was die Schulleitung hier tut */
  input: string;
  /** Was die App daraus macht */
  output: string;
  state: 'done' | 'partial' | 'open' | 'optional';
  status: string;
  target: StepTarget;
}

export function setupSteps(model: PlanModel, placedUnits: number): SetupStep[] {
  const d = model.data;
  const steps: SetupStep[] = [];
  const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  /** Fortschritt „x von y vollständig“ */
  const progress = (total: number, ok: number, none: string, all: string, some: string): Pick<SetupStep, 'state' | 'status'> =>
    total === 0 ? { state: 'open', status: none } : ok === total ? { state: 'done', status: all } : { state: 'partial', status: some };

  steps.push({
    id: 'zeitraster', phase: 'input', title: 'Zeitraster', target: { page: 'master', tab: 'zeitraster' },
    input: 'Unterrichtstage, Stundenzeiten und Pausen. Übliche Zeiten sind voreingestellt.',
    output: 'Alle Plätze im Wochenplan.',
    state: 'done', status: `${d.grid.days.length} Tage, ${d.grid.periods.length} Stunden pro Tag`,
  });
  steps.push({
    id: 'faecher', phase: 'input', title: 'Fächer', target: { page: 'master', tab: 'faecher' },
    input: 'Name, Kürzel und Raumtyp. Fächer wie Religion oder 2. Fremdsprache auf „Teilgruppen“ stellen.',
    output: 'Welche Räume und Tageszeiten für ein Fach passen.',
    ...progress(d.subjects.length, d.subjects.length, 'noch keine Fächer', count(d.subjects.length, 'Fach', 'Fächer'), ''),
  });
  const tOk = d.teachers.filter((t) => t.subjectIds.length > 0 && t.deputat > 0).length;
  steps.push({
    id: 'lehrkraefte', phase: 'input', title: 'Lehrkräfte', target: { page: 'master', tab: 'lehrkraefte' },
    input: 'Name, Kürzel, Deputat, Fächer und Sperrzeiten.',
    output: 'Wie viele Stunden schon verteilt sind und wer zu viele hat.',
    ...progress(d.teachers.length, tOk, 'noch keine Lehrkräfte', count(d.teachers.length, 'Lehrkraft', 'Lehrkräfte'), `${d.teachers.length - tOk} von ${d.teachers.length} ohne Fach oder Deputat`),
  });
  steps.push({
    id: 'raeume', phase: 'input', title: 'Räume', target: { page: 'master', tab: 'raeume' },
    input: 'Raumname, Typ (z. B. Klassenraum, Sporthalle) und Plätze. Sperrzeiten nur, wenn ein Raum nicht immer frei ist, etwa eine geteilte Sporthalle.',
    output: 'Welche Gruppe in welchen Raum passt.',
    ...progress(d.rooms.length, d.rooms.length, 'noch keine Räume', count(d.rooms.length, 'Raum', 'Räume'), ''),
  });
  steps.push({
    id: 'klassen', phase: 'input', title: 'Klassen', target: { page: 'master', tab: 'klassen' },
    input: 'Name und Jahrgang. Klassenlehrkraft und Stammraum sind freiwillig.',
    output: 'Klassengröße und Wochenstunden je Klasse.',
    ...progress(d.classes.length, d.classes.length, 'noch keine Klassen', count(d.classes.length, 'Klasse', 'Klassen'), ''),
  });
  const sized = d.classes.filter((c) => classSize(d, c) > 0).length;
  const wrong = d.classes.filter((c) => isSummary(c) && d.attributeDefs.some((a) => restCount(d, c, a.key) < 0));
  steps.push({
    id: 'schueler', phase: 'input', title: 'Schüler', target: { page: 'master', tab: 'schueler' },
    input: 'Entweder nur Zahlen pro Klasse (ohne Namen) oder eine Namensliste.',
    output: 'Gruppengrößen und passende Räume.',
    ...progress(d.classes.length, sized, 'erst Klassen anlegen', `alle ${d.classes.length} Klassen erfasst`, `${sized} von ${d.classes.length} Klassen erfasst`),
    ...(wrong.length ? { state: 'partial' as const, status: `Zahlen passen nicht: ${wrong.map((c) => c.name).join(', ')}` } : {}),
  });
  const grades = [...new Set(d.classes.map((c) => c.grade))].sort((a, b) => a - b);
  const filled = (grade: number) => Object.values(d.curricula.find((c) => c.grade === grade)?.hours ?? {}).some((h) => h > 0);
  const noTrack = d.classes.filter((c) => trackMissing(d, c));
  const missingGrades = grades.filter((g) => !filled(g));
  steps.push({
    id: 'stundentafel', phase: 'input', title: 'Stundentafel', target: { page: 'master', tab: 'stundentafel' },
    input: 'Wochenstunden je Fach und Jahrgang. Gibt es Zweige, auch die Abweichungen je Zweig und den Zweig jeder Klasse.',
    output: 'Welche Kurse jede Klasse braucht und was noch fehlt.',
    ...progress(grades.length, grades.length - missingGrades.length, 'erst Klassen anlegen', count(grades.length, 'Jahrgang ausgefüllt', 'Jahrgänge ausgefüllt'), `Jahrgang ${missingGrades.join(', ')} fehlt`),
    ...(noTrack.length && !missingGrades.length ? { state: 'partial' as const, status: `Zweig fehlt: ${noTrack.map((c) => c.name).join(', ')}` } : {}),
  });
  const electives = d.groups.filter((g) => g.elective);
  const openElectives = electives.filter((g) => !model.groupSize.get(g.id) || !model.groupClasses.get(g.id)?.length || !g.teacherIds.length).length;
  steps.push({
    id: 'wahlfaecher', phase: 'input', title: 'Wahlfächer', target: { page: 'master', tab: 'wahlfaecher' },
    input: 'Freiwillige Kurse wie Chor oder Theater: Stunden, Jahrgänge, Teilnehmerzahl und Lehrkraft.',
    output: 'Einen Termin außerhalb des Pflichtunterrichts der beteiligten Klassen.',
    ...(electives.length === 0
      ? { state: 'optional' as const, status: 'freiwillig, noch keine' }
      : openElectives
        ? { state: 'partial' as const, status: `${openElectives} von ${electives.length} unvollständig` }
        : { state: 'done' as const, status: count(electives.length, 'Wahlfach', 'Wahlfächer') }),
  });

  // Ab hier legt die App an, die Schulleitung prüft und ändert.
  const subjects = new Map(d.subjects.map((s) => [s.id, s]));
  const plan = planCourses(d);
  const need = plan.total;
  const have = need - plan.added.length;
  const outdated = plan.changed.length + plan.removed.length;
  const noTeacher = d.groups.filter((g) => !g.teacherIds.length).length;
  steps.push({
    id: 'kurse', phase: 'generate', title: 'Kurse anlegen', target: { page: 'master', tab: 'stundentafel' },
    input: 'In der Stundentafel auf „Anlegen + Lehrkräfte zuweisen“ klicken.',
    output: 'Alle Klassenkurse und Zweigkurse mit passender Lehrkraft. Unter „Lerngruppen“ kannst du jede Zuweisung ändern.',
    ...(need === 0
      ? { state: 'open' as const, status: 'braucht zuerst die Stundentafel' }
      : have === 0
        ? { state: 'open' as const, status: `${need} Kurse anzulegen` }
        : have < need || outdated || noTeacher
          ? { state: 'partial' as const, status: have < need ? `${have} von ${need} Kursen angelegt` : outdated ? `${count(outdated, 'Kurs passt', 'Kurse passen')} nicht mehr zu den Zweigen` : `${count(noTeacher, 'Gruppe', 'Gruppen')} ohne Lehrkraft` }
          : { state: 'done' as const, status: `${have} Kurse angelegt` }),
  });
  const families = new Set<string>();
  for (const c of checkCurriculum(model)) for (const l of c.missing) if (l.subjectId.startsWith('family:') || subjects.get(l.subjectId)?.groupMode === 'subgroup') families.add(l.label);
  const usesSubgroups = d.curricula.some((c) => Object.entries(c.hours).some(([sid, h]) => h > 0 && subjects.get(sid)?.groupMode === 'subgroup'));
  const bandChecks = checkBands(model);
  const free = bandChecks.reduce((n, b) => n + b.unassigned.reduce((m, u) => m + u.count, 0), 0);
  const bandProblems = bandChecks.filter((b) => b.over.length || b.double.length).length;
  steps.push({
    id: 'teilgruppen', phase: 'generate', title: 'Teilgruppen und Schienen', target: { page: 'groups', tab: 'teilgruppen' },
    input: 'Für Religion, Fremdsprachen usw.: Merkmal wählen, Gruppe bilden, gleichzeitige Gruppen als Schiene koppeln.',
    output: 'Gruppengrößen aus den Schülerzahlen und wer noch keine Gruppe hat.',
    ...(!usesSubgroups
      ? { state: 'optional' as const, status: 'nicht nötig, solange kein Fach „Teilgruppen“ nutzt' }
      : families.size
        ? { state: d.groups.some((g) => !g.classId && !g.elective) ? ('partial' as const) : ('open' as const), status: `offen: ${[...families].join(', ')}` }
        : bandProblems
          ? { state: 'partial' as const, status: `${count(bandProblems, 'Schiene', 'Schienen')} prüfen` }
          : { state: 'done' as const, status: `${count(d.groups.filter((g) => !g.classId && !g.elective).length, 'Teilgruppe', 'Teilgruppen')}, ${count(d.bands.length, 'Schiene', 'Schienen')}${free ? `, ${free}× ohne Gruppe` : ''}` }),
  });
  steps.push({
    id: 'plan', phase: 'calc', title: 'Stundenplan berechnen', target: { page: 'solver' },
    input: 'Solver starten und das Ergebnis übernehmen.',
    output: 'Tag, Stunde und Raum für jeden Kurs. Danach kannst du unter „Planung“ alles verschieben.',
    ...(model.units.length === 0
      ? { state: 'open' as const, status: 'braucht zuerst Kurse' }
      : placedUnits === 0
        ? { state: 'open' as const, status: `${model.units.length} Einheiten zu verteilen` }
        : placedUnits < model.units.length
          ? { state: 'partial' as const, status: `${placedUnits} von ${model.units.length} Einheiten verteilt` }
          : { state: 'done' as const, status: `alle ${model.units.length} Einheiten verteilt` }),
  });
  return steps;
}
