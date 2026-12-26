import { useMemo, useState } from 'react';
import { Plus, Trash2, Wand2 } from 'lucide-react';
import { useStore, uid } from '../../store/store';
import type { TeachingGroup } from '../../domain/types';
import { useModel } from '../hooks';
import { autoAssignTeachers } from '../../domain/checks';
import { ConfirmDialog, NumberInput, Pill, TextInput, classSort, useToast } from '../common';
import { CalcTh, InputGuide } from '../kinds';

export function GroupsPage() {
  const model = useModel();
  const data = useStore((s) => s.data);
  const upsert = useStore((s) => s.upsert);
  const remove = useStore((s) => s.remove);
  const patch = useStore((s) => s.patch);
  const toast = useToast();
  const [classId, setClassId] = useState('');
  const [mode, setMode] = useState<'all' | 'class' | 'subgroup'>('all');
  const [q, setQ] = useState('');
  const [del, setDel] = useState<TeachingGroup | null>(null);
  const classes = useMemo(() => [...data.classes].sort(classSort), [data.classes]);
  const teachers = useMemo(() => [...data.teachers].sort((a, b) => a.name.localeCompare(b.name)), [data.teachers]);

  const list = useMemo(
    () =>
      data.groups
        .filter((g) => (!classId || (model.groupClasses.get(g.id) ?? []).includes(classId)) && (mode === 'all' || (mode === 'class' ? !!g.classId : !g.classId)) && (!q || g.name.toLowerCase().includes(q.toLowerCase())))
        .sort((a, b) => {
          const ca = a.classId ? model.classById.get(a.classId) : undefined;
          const cb = b.classId ? model.classById.get(b.classId) : undefined;
          return (ca ? 0 : 1) - (cb ? 0 : 1) || (ca && cb ? classSort(ca, cb) : 0) || a.name.localeCompare(b.name);
        }),
    [data.groups, classId, mode, q, model],
  );
  const set = (g: TeachingGroup, p: Partial<TeachingGroup>) => upsert('groups', { ...g, ...p });
  const add = () => {
    const subject = data.subjects[0];
    if (!subject) return toast('Zuerst ein Fach anlegen.', 'bad');
    const cls = classId ? model.classById.get(classId) : undefined;
    upsert('groups', { id: uid('grp'), name: cls ? `${cls.name} ${subject.short}` : `Neue Gruppe`, subjectId: subject.id, teacherIds: [], weeklyHours: 2, classId: cls?.id, studentIds: [] });
  };
  const assignAll = () => {
    const open = data.groups.filter((g) => g.teacherIds.length === 0);
    if (!open.length) return toast('Alle Lerngruppen haben eine Lehrkraft.');
    const assigned = autoAssignTeachers(data, open);
    const byId = new Map(assigned.map((g) => [g.id, g]));
    patch({ groups: data.groups.map((g) => byId.get(g.id) ?? g) });
    toast(`${assigned.filter((g) => g.teacherIds.length).length} von ${open.length} Gruppen zugewiesen.`, 'ok');
  };

  return (
    <div className="stack">
      <InputGuide
        items={{
          auto: 'Klassenkurse und Lehrkräfte legt die App aus der Stundentafel an. Du kannst jede Zeile ändern, zum Beispiel eine andere Lehrkraft wählen.',
          calc: 'Zahl der Schüler je Gruppe und die Schiene.',
        }}
      />
      <div className="row row--between">
        <div className="row">
          <select className="select" style={{ width: 'auto' }} value={classId} onChange={(e) => setClassId(e.target.value)} aria-label="Klasse">
            <option value="">Alle Klassen</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select className="select" style={{ width: 'auto' }} value={mode} onChange={(e) => setMode(e.target.value as typeof mode)} aria-label="Art">
            <option value="all">Alle Gruppen</option>
            <option value="class">Klassenverband</option>
            <option value="subgroup">Teilgruppen / Kurse</option>
          </select>
          <input className="input input--inline" placeholder="Suchen…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Suchen" />
          <span className="muted small">{list.length} von {data.groups.length}</span>
        </div>
        <div className="row">
          <button className="btn" onClick={assignAll} title="Lehrkräfte mit Lehrbefähigung und freiem Deputat auf Gruppen ohne Lehrkraft verteilen">
            <Wand2 /> Lehrkräfte auffüllen
          </button>
          <button className="btn btn--primary" onClick={add}>
            <Plus /> Lerngruppe
          </button>
        </div>
      </div>
      <div className="panel panel__body--flush table-wrap" style={{ maxHeight: '70vh', overflow: 'auto' }}>
        <table className="table table--dense">
          <thead>
            <tr>
              <th>Lerngruppe</th>
              <th>Fach</th>
              <th>Klasse / Mitglieder</th>
              <th>Lehrkräfte</th>
              <th className="num">h/Woche</th>
              <CalcTh title="Wird im Reiter „Schienen“ gekoppelt">Schiene</CalcTh>
              <th>Wunschraum</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {list.map((g) => {
              const s = model.subjectById.get(g.subjectId);
              const size = model.groupSize.get(g.id) ?? 0;
              const classesOf = (model.groupClasses.get(g.id) ?? []).map((c) => model.classById.get(c)?.name).join(', ');
              return (
                <tr key={g.id}>
                  <td>
                    <TextInput value={g.name} onCommit={(v) => set(g, { name: v })} />
                  </td>
                  <td>
                    <select className="select" value={g.subjectId} onChange={(e) => set(g, { subjectId: e.target.value })}>
                      {data.subjects.map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.name}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="small">
                    {g.classId ? (
                      <select className="select" value={g.classId} onChange={(e) => set(g, { classId: e.target.value })}>
                        {classes.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} (ganze Klasse)
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span>
                        {g.elective && <Pill kind="accent">Wahlfach</Pill>} <Pill>{size} Schüler</Pill> <span className="muted">{classesOf || 'keine Klasse'}</span>
                      </span>
                    )}
                  </td>
                  <td>
                    <div className="wrap">
                      {g.teacherIds.map((tid) => {
                        const t = model.teacherById.get(tid);
                        const ok = t?.subjectIds.includes(g.subjectId);
                        return (
                          <span key={tid} className={`pill ${ok ? '' : 'pill--warn'}`} title={ok ? t?.name : `${t?.name}: keine Lehrbefähigung für ${s?.name}`} style={{ cursor: 'pointer' }} onClick={() => set(g, { teacherIds: g.teacherIds.filter((x) => x !== tid) })}>
                            {t?.short ?? tid} ×
                          </span>
                        );
                      })}
                      <select className="select select--sm" style={{ width: 48 }} value="" onChange={(e) => e.target.value && set(g, { teacherIds: [...g.teacherIds, e.target.value] })} aria-label="Lehrkraft hinzufügen">
                        <option value="">+</option>
                        {teachers.filter((t) => !g.teacherIds.includes(t.id)).map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.short} · {t.name}
                            {t.subjectIds.includes(g.subjectId) ? '' : ' (ohne Befähigung)'}
                          </option>
                        ))}
                      </select>
                    </div>
                  </td>
                  <td className="num">
                    <NumberInput value={g.weeklyHours} min={0} max={12} onCommit={(v) => set(g, { weeklyHours: v })} style={{ width: 56 }} />
                  </td>
                  <td className="small calc">{g.bandId ? model.bandById.get(g.bandId)?.name : '–'}</td>
                  <td>
                    <select className="select select--sm" value={g.preferredRoomId ?? ''} onChange={(e) => set(g, { preferredRoomId: e.target.value || undefined })} aria-label="Wunschraum">
                      <option value="">automatisch</option>
                      {data.rooms.filter((r) => r.type === (s?.roomType ?? 'standard')).map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <button className="btn btn--ghost btn--icon btn--sm" onClick={() => setDel(g)} aria-label="Löschen">
                      <Trash2 />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {del && <ConfirmDialog title={`${del.name} löschen?`} danger confirmLabel="Löschen" text="Platzierte Stunden dieser Gruppe verschwinden aus allen Entwürfen." onCancel={() => setDel(null)} onConfirm={() => { remove('groups', del.id); setDel(null); }} />}
    </div>
  );
}
