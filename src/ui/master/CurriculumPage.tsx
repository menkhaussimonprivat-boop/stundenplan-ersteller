import { useMemo, useState } from 'react';
import { Wand2, Plus } from 'lucide-react';
import { useStore } from '../../store/store';
import { useModel } from '../hooks';
import { autoAssignTeachers, checkCurriculum, generateClassGroups } from '../../domain/checks';
import { NumberInput, Pill, classSort, useToast } from '../common';
import { InputGuide, KindTag } from '../kinds';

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
  const generate = (withTeachers: boolean) => {
    let groups = generateClassGroups(data);
    if (!groups.length) return toast('Alle Klassenkurse laut Stundentafel existieren bereits.', 'info');
    if (withTeachers) groups = autoAssignTeachers(data, groups);
    patch({ groups: [...data.groups, ...groups] });
    const without = groups.filter((g) => g.teacherIds.length === 0).length;
    toast(`${groups.length} Klassenkurse angelegt${withTeachers ? `, ${groups.length - without} mit Lehrkraft` : ''}.`, 'ok');
  };

  return (
    <div className="stack stack--lg">
      <div className="row row--between">
        <InputGuide
          items={{
            input: 'Wochenstunden je Fach und Jahrgang.',
            auto: 'Mit „Anlegen + Lehrkräfte zuweisen“ erstellt die App alle Klassenkurse. Fächer mit „Teilgruppen“ bildest du danach unter „Lerngruppen & Schienen“.',
            calc: 'Summe je Jahrgang und der Abgleich unten: welche Kurse einer Klasse noch fehlen.',
          }}
        />
        <div className="row">
          <button className="btn" onClick={() => generate(false)}>
            <Plus /> Klassenkurse anlegen
          </button>
          <button className="btn btn--primary" onClick={() => generate(true)} title="Fehlende Klassenkurse anlegen und Lehrkräfte mit Lehrbefähigung und freiem Deputat zuweisen">
            <Wand2 /> Anlegen + Lehrkräfte zuweisen
          </button>
        </div>
      </div>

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
                <th>Fach</th>
                {grades.map((g) => (
                  <th key={g.grade} className="num">
                    Jg. {g.grade}
                  </th>
                ))}
              </tr>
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
                    <td key={g.grade} className="num">
                      <NumberInput value={g.hours[s.id] ?? 0} min={0} max={10} onCommit={(v) => setHours(g.grade, s.id, v)} style={{ width: 56 }} aria-label={`${s.name} Jahrgang ${g.grade}`} />
                    </td>
                  ))}
                </tr>
              ))}
              <tr>
                <td className="calc">
                  <b>Summe (Alternativfächer einfach gezählt)</b>
                </td>
                {grades.map((g) => {
                  const fam = new Map<string, number>();
                  let sum = 0;
                  for (const s of subjects) {
                    const h = g.hours[s.id] ?? 0;
                    if (s.family) fam.set(s.family, Math.max(fam.get(s.family) ?? 0, h));
                    else sum += h;
                  }
                  for (const v of fam.values()) sum += v;
                  return (
                    <td key={g.grade} className="num calc">
                      <b>{sum}</b>
                    </td>
                  );
                })}
              </tr>
            </tbody>
          </table>
        </div>
      </div>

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
                const ok = !ch.noCurriculum && ch.missing.length === 0 && ch.extra.length === 0;
                return (
                  <tr key={c.id}>
                    <td>
                      <b>{c.name}</b> <span className="faint tiny">Jg. {c.grade}</span>
                    </td>
                    <td>{ch.noCurriculum ? <Pill kind="warn">keine Stundentafel</Pill> : ok ? <Pill kind="ok">vollständig</Pill> : <Pill kind="bad">{ch.missing.length} fehlend</Pill>}</td>
                    <td className="small">{ch.missing.map((m) => `${m.label} ${m.actual}/${m.required} h`).join(', ') || '–'}</td>
                    <td className="small">{ch.extra.map((m) => `${m.label} ${m.actual} statt ${m.required} h`).join(', ') || '–'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
