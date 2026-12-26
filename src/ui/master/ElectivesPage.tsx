import { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useStore, uid } from '../../store/store';
import type { TeachingGroup } from '../../domain/types';
import { hasMembers } from '../../domain/model';
import { useModel } from '../hooks';
import { ConfirmDialog, EmptyState, NumberInput, TextInput, useToast } from '../common';
import { CalcTh, InputGuide } from '../kinds';

/** Freiwillige Kurse außerhalb der Stundentafel, z. B. Chor, Theater oder eine weitere Sprache. */
export function ElectivesPage() {
  const model = useModel();
  const data = useStore((s) => s.data);
  const upsert = useStore((s) => s.upsert);
  const remove = useStore((s) => s.remove);
  const toast = useToast();
  const [del, setDel] = useState<TeachingGroup | null>(null);
  const list = data.groups.filter((g) => g.elective);
  const grades = useMemo(() => [...new Set(data.classes.map((c) => c.grade))].sort((a, b) => a - b), [data.classes]);
  const teachers = useMemo(() => [...data.teachers].sort((a, b) => a.name.localeCompare(b.name)), [data.teachers]);
  const set = (g: TeachingGroup, p: Partial<TeachingGroup>) => upsert('groups', { ...g, ...p });
  const add = () => {
    if (!data.subjects.length) return toast('Zuerst ein Fach anlegen.', 'bad');
    upsert('groups', { id: uid('grp'), name: 'Neues Wahlfach', subjectId: data.subjects[0].id, teacherIds: [], weeklyHours: 2, studentIds: [], elective: { grades: [], size: 0 } });
  };
  const addButton = (
    <button className="btn btn--primary" onClick={add}>
      <Plus /> Wahlfach
    </button>
  );

  return (
    <div className="stack">
      <div className="row row--between">
        <InputGuide
          items={{
            input: 'Name, Stunden, Jahrgänge, Teilnehmerzahl und Lehrkraft. Das Fach bestimmt den Raum und wer es unterrichten darf. Namen brauchst du nicht.',
            calc: 'Einen Termin, an dem keine Klasse dieser Jahrgänge Pflichtunterricht hat. Wahlfächer zählen nicht zum Soll der Stundentafel, aber zum Deputat der Lehrkraft.',
          }}
        />
        {list.length > 0 && addButton}
      </div>
      {list.length === 0 ? (
        <EmptyState title="Noch keine Wahlfächer" text="Zum Beispiel Chor, Theater oder eine zusätzliche Sprache. Du kannst diesen Schritt auch auslassen." action={addButton} />
      ) : (
        <div className="panel panel__body--flush table-wrap">
          <table className="table table--dense">
            <thead>
              <tr>
                <th>Wahlfach</th>
                <th>Fach</th>
                <th className="num">h/Woche</th>
                <th>Jahrgänge</th>
                <th className="num">Teilnehmer</th>
                <th>Lehrkraft</th>
                <CalcTh>Klassen</CalcTh>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {list.map((g) => {
                const e = g.elective!;
                const members = hasMembers(g);
                const able = teachers.filter((t) => t.subjectIds.includes(g.subjectId));
                return (
                  <tr key={g.id}>
                    <td>
                      <TextInput value={g.name} onCommit={(v) => set(g, { name: v })} aria-label="Name des Wahlfachs" />
                    </td>
                    <td>
                      <select className="select" value={g.subjectId} onChange={(ev) => set(g, { subjectId: ev.target.value })} aria-label={`Fach von ${g.name}`}>
                        {data.subjects.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="num">
                      <NumberInput value={g.weeklyHours} min={1} max={10} onCommit={(v) => set(g, { weeklyHours: Math.round(v) })} style={{ width: 56 }} aria-label={`Wochenstunden von ${g.name}`} />
                    </td>
                    <td>
                      <div className="wrap">
                        {members ? (
                          <span className="small muted">aus den zugewiesenen Schülern</span>
                        ) : (
                          grades.map((y) => {
                            const on = e.grades.includes(y);
                            return (
                              <button key={y} className={`btn btn--sm ${on ? 'btn--primary' : ''}`} aria-pressed={on} aria-label={`Jahrgang ${y}`} onClick={() => set(g, { elective: { ...e, grades: on ? e.grades.filter((x) => x !== y) : [...e.grades, y].sort((a, b) => a - b) } })}>
                                {y}
                              </button>
                            );
                          })
                        )}
                      </div>
                    </td>
                    <td className={`num ${members ? 'calc' : ''}`}>
                      {members ? model.groupSize.get(g.id) : <NumberInput value={e.size} min={0} max={200} onCommit={(v) => set(g, { elective: { ...e, size: Math.round(v) } })} style={{ width: 64 }} aria-label={`Teilnehmer von ${g.name}`} />}
                    </td>
                    <td>
                      <select className="select" value={g.teacherIds[0] ?? ''} onChange={(ev) => set(g, { teacherIds: ev.target.value ? [ev.target.value] : [] })} aria-label={`Lehrkraft von ${g.name}`}>
                        <option value="">–</option>
                        {able.length > 0 && (
                          <optgroup label="mit Lehrbefähigung">
                            {able.map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.short} · {t.name}
                              </option>
                            ))}
                          </optgroup>
                        )}
                        <optgroup label="andere">
                          {teachers.filter((t) => !able.includes(t)).map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.short} · {t.name}
                            </option>
                          ))}
                        </optgroup>
                      </select>
                    </td>
                    <td className="small calc">{(model.groupClasses.get(g.id) ?? []).map((c) => model.classById.get(c)?.name).join(', ') || '–'}</td>
                    <td>
                      <button className="btn btn--ghost btn--icon btn--sm" onClick={() => setDel(g)} aria-label={`${g.name} löschen`}>
                        <Trash2 />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <div className="callout small">
        Zwei Wahlfächer können gleichzeitig liegen, weil die App nicht weiß, wer beide besucht. Sollen sie sich nicht überschneiden, weise die Schüler unter „Lerngruppen & Schienen“ → „Teilgruppen zuweisen“ zu. In der Unter- und Mittelstufe ist Wartezeit bis zum Wahlfach erlaubt, die App hält sie aber kurz.
      </div>
      {del && (
        <ConfirmDialog
          title={`${del.name} löschen?`}
          danger
          confirmLabel="Löschen"
          text="Platzierte Stunden dieses Wahlfachs verschwinden aus allen Entwürfen."
          onCancel={() => setDel(null)}
          onConfirm={() => {
            remove('groups', del.id);
            setDel(null);
          }}
        />
      )}
    </div>
  );
}
