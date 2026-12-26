import { Fragment, useMemo, useState } from 'react';
import { Wand2, Plus } from 'lucide-react';
import { useStore } from '../../store/store';
import { useModel } from '../hooks';
import { autoAssignTeachers, checkCurriculum } from '../../domain/checks';
import { gradeTracks, hoursFor, planCourses, setTrackHours, trackMissing, type CoursePlan } from '../../domain/tracks';
import type { Curriculum } from '../../domain/types';
import { ConfirmDialog, NumberInput, OptionalNumberInput, Pill, classSort, useToast } from '../common';
import { InputGuide, KindTag } from '../kinds';
import { ClassTracksPanel, TracksPanel } from './TracksPanel';

export function CurriculumPage() {
  const model = useModel();
  const data = useStore((s) => s.data);
  const patch = useStore((s) => s.patch);
  const toast = useToast();
  const [newGrade, setNewGrade] = useState(5);
  const grades = useMemo(() => [...data.curricula].sort((a, b) => a.grade - b.grade), [data.curricula]);
  const check = useMemo(() => checkCurriculum(model), [model]);
  const classes = useMemo(() => [...data.classes].sort(classSort), [data.classes]);
  const subjects = data.subjects;

  const setHours = (grade: number, subjectId: string, hours: number) => {
    patch({ curricula: data.curricula.map((c) => (c.grade === grade ? { ...c, hours: { ...c.hours, [subjectId]: hours } } : c)) });
  };
  const addGrade = () => {
    if (grades.some((g) => g.grade === newGrade)) return toast('Diesen Jahrgang gibt es schon.', 'bad');
    patch({ curricula: [...data.curricula, { grade: newGrade, hours: {} }] });
  };
  const [ask, setAsk] = useState<{ plan: CoursePlan; withTeachers: boolean } | null>(null);
  const apply = (plan: CoursePlan, withTeachers: boolean) => {
    const fresh = new Map((withTeachers ? autoAssignTeachers({ ...data, groups: plan.groups }, plan.added) : plan.added).map((g) => [g.id, g]));
    patch({ groups: plan.groups.map((g) => fresh.get(g.id) ?? g), bands: plan.bands });
    const taught = [...fresh.values()].filter((g) => g.teacherIds.length).length;
    const parts = [
      plan.added.length && `${plan.added.length} Kurse angelegt${withTeachers ? ` (${taught} mit Lehrkraft)` : ''}`,
      plan.changed.length && `${plan.changed.length} angepasst`,
      plan.removed.length && `${plan.removed.length} entfernt`,
    ].filter(Boolean);
    toast(`${parts.join(', ')}.${undecided.length ? ` Es fehlt noch der Zweig für ${undecided.join(', ')}.` : ''}`, 'ok');
    setAsk(null);
  };
  const generate = (withTeachers: boolean) => {
    const plan = planCourses(data);
    if (plan.added.length + plan.changed.length + plan.removed.length === 0)
      return undecided.length ? toast(`Trage zuerst den Zweig für ${undecided.join(', ')} ein.`, 'bad') : toast('Alle Kurse laut Stundentafel existieren bereits.', 'info');
    if (plan.removed.length) setAsk({ plan, withTeachers });
    else apply(plan, withTeachers);
  };
  const undecided = classes.filter((c) => trackMissing(data, c)).map((c) => c.name);
  const anyTracks = grades.some((g) => gradeTracks(data, g.grade).length > 0);
  /** Wochenstunden je Schüler: von Alternativfächern zählt eines. */
  const sum = (cur: Curriculum, track?: string) => {
    const fam = new Map<string, number>();
    let total = 0;
    for (const s of subjects) {
      const h = hoursFor(cur, s.id, track);
      if (s.family) fam.set(s.family, Math.max(fam.get(s.family) ?? 0, h));
      else total += h;
    }
    for (const v of fam.values()) total += v;
    return total;
  };

  return (
    <div className="stack stack--lg">
      <div className="row row--between">
        <InputGuide
          items={{
            input: 'Wochenstunden je Fach und Jahrgang. Gibt es Zweige, zusätzlich die Abweichungen je Zweig und den Zweig jeder Klasse. Wahlfächer haben einen eigenen Reiter.',
            auto: 'Mit „Anlegen + Lehrkräfte zuweisen“ erstellt die App alle Klassenkurse und die Kurse der Zweige. In gemischten Klassen laufen die Zweige gleichzeitig (als Schiene). Wahl zwischen Fächern wie Latein oder Französisch bildest du danach unter „Lerngruppen & Schienen“.',
            calc: 'Summe je Jahrgang und der Abgleich unten: welche Kurse einer Klasse noch fehlen.',
          }}
        />
        <div className="row">
          <button className="btn" onClick={() => generate(false)}>
            <Plus /> Kurse anlegen
          </button>
          <button className="btn btn--primary" onClick={() => generate(true)} title="Fehlende Kurse anlegen und Lehrkräfte mit Lehrbefähigung und freiem Deputat zuweisen">
            <Wand2 /> Anlegen + Lehrkräfte zuweisen
          </button>
        </div>
      </div>

      <TracksPanel />

      <div className="panel">
        <div className="panel__head">
          <h3>Stundentafel (Wochenstunden je Fach)</h3>
          <div className="row">
            <NumberInput value={newGrade} min={1} max={13} onCommit={setNewGrade} style={{ width: 70 }} aria-label="Jahrgang" />
            <button className="btn btn--sm" onClick={addGrade}>
              <Plus /> Jahrgang
            </button>
          </div>
        </div>
        <div className="panel__body panel__body--flush table-wrap">
          <table className="table table--dense">
            <thead>
              <tr>
                <th rowSpan={anyTracks ? 2 : 1}>Fach</th>
                {grades.map((g) => {
                  const n = gradeTracks(data, g.grade).length;
                  return (
                    <th key={g.grade} className={`num ${anyTracks ? 'group-start' : ''}`} colSpan={n + 1} rowSpan={anyTracks && !n ? 2 : 1} style={n ? { textAlign: 'center' } : undefined}>
                      Jg. {g.grade}
                    </th>
                  );
                })}
              </tr>
              {anyTracks && (
                <tr>
                  {grades.map((g) => {
                    const tracks = gradeTracks(data, g.grade);
                    return tracks.length ? (
                      <Fragment key={g.grade}>
                        <th className="num group-start">alle</th>
                        {tracks.map((t) => (
                          <th key={t} className="num th--track" title={t}>
                            {t}
                          </th>
                        ))}
                      </Fragment>
                    ) : null;
                  })}
                </tr>
              )}
            </thead>
            <tbody>
              {subjects.map((s) => (
                <tr key={s.id}>
                  <td>
                    <span className="swatch" style={{ background: s.color }} /> {s.name}
                    {s.family && <span className="faint tiny"> · {s.family}</span>}
                    {s.groupMode === 'subgroup' && <span className="faint tiny"> · Teilgruppen</span>}
                  </td>
                  {grades.map((g) => (
                    <Fragment key={g.grade}>
                      <td className={`num ${anyTracks ? 'group-start' : ''}`}>
                        <NumberInput value={g.hours[s.id] ?? 0} min={0} max={10} onCommit={(v) => setHours(g.grade, s.id, v)} style={{ width: 56 }} aria-label={`${s.name} Jahrgang ${g.grade}`} />
                      </td>
                      {gradeTracks(data, g.grade).map((t) => (
                        <td key={t} className="num">
                          <OptionalNumberInput
                            value={g.trackHours?.[t]?.[s.id]}
                            max={10}
                            placeholder={String(g.hours[s.id] ?? 0)}
                            onCommit={(v) => patch(setTrackHours(data, g.grade, t, s.id, v))}
                            style={{ width: 56 }}
                            title="Leer lassen, wenn es wie bei „alle“ ist"
                            aria-label={`${s.name} Jahrgang ${g.grade} ${t}`}
                          />
                        </td>
                      ))}
                    </Fragment>
                  ))}
                </tr>
              ))}
              <tr>
                <td className="calc">
                  <b>Summe (Alternativfächer einfach gezählt)</b>
                </td>
                {grades.map((g) => (
                  <Fragment key={g.grade}>
                    <td className={`num calc ${anyTracks ? 'group-start' : ''}`}>
                      <b>{sum(g)}</b>
                    </td>
                    {gradeTracks(data, g.grade).map((t) => (
                      <td key={t} className="num calc">
                        <b>{sum(g, t)}</b>
                      </td>
                    ))}
                  </Fragment>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
        {anyTracks && <div className="panel__body small muted">In den Zweigspalten trägst du nur Abweichungen ein. Ein leeres Feld übernimmt den grauen Wert von „alle“, eine 0 bedeutet: Der Zweig hat das Fach nicht.</div>}
      </div>

      <ClassTracksPanel />

      <div className="panel panel--calc">
        <div className="panel__head">
          <h3>Abgleich je Klasse: Soll laut Stundentafel vs. zugewiesene Lerngruppen</h3>
          <KindTag kind="calc" />
        </div>
        <div className="panel__body panel__body--flush table-wrap">
          <table className="table table--dense">
            <thead>
              <tr>
                <th>Klasse</th>
                <th>Status</th>
                <th>Fehlend</th>
                <th>Zu viel</th>
              </tr>
            </thead>
            <tbody>
              {classes.map((c) => {
                const ch = check.find((x) => x.classId === c.id);
                if (!ch) return null;
                const ok = !ch.noCurriculum && !ch.noTrack && ch.missing.length === 0 && ch.extra.length === 0;
                return (
                  <tr key={c.id}>
                    <td>
                      <b>{c.name}</b> <span className="faint tiny">Jg. {c.grade}</span>
                    </td>
                    <td>{ch.noCurriculum ? <Pill kind="warn">keine Stundentafel</Pill> : ch.noTrack ? <Pill kind="warn">Zweig fehlt</Pill> : ok ? <Pill kind="ok">vollständig</Pill> : ch.missing.length ? <Pill kind="bad">{ch.missing.length} fehlend</Pill> : <Pill kind="warn">{ch.extra.length} zu viel</Pill>}</td>
                    <td className="small">{ch.missing.map((m) => `${m.label} ${m.actual}/${m.required} h`).join(', ') || '–'}</td>
                    <td className="small">{ch.extra.map((m) => `${m.label} ${m.actual} statt ${m.required} h`).join(', ') || '–'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {ask && (
        <ConfirmDialog
          title={`${ask.plan.removed.length} Kurse entfernen?`}
          danger
          confirmLabel="Anlegen und entfernen"
          text={
            <div className="stack">
              <p>Diese Kurse passen nicht mehr zu den Zweigen. Ihre Stunden verschwinden auch aus allen Entwürfen:</p>
              <p><b>{ask.plan.removed.map((g) => g.name).join(', ')}</b></p>
              <p className="muted small">
                Neu angelegt: {ask.plan.added.map((g) => g.name).join(', ') || 'nichts'}
                {ask.plan.changed.length > 0 && `. Angepasst: ${ask.plan.changed.map((g) => g.name).join(', ')}`}
              </p>
            </div>
          }
          onCancel={() => setAsk(null)}
          onConfirm={() => apply(ask.plan, ask.withTeachers)}
        />
      )}
    </div>
  );
}
