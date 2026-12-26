import { useMemo, useState } from 'react';
import { Filter, UserPlus } from 'lucide-react';
import { useStore, uid } from '../../store/store';
import { useModel } from '../hooks';
import { filterStudents } from '../../domain/checks';
import { Field, Pill, classSort, useToast } from '../common';

/** FR-B2: Schüler nach Profil-Attributen klassenübergreifend filtern und per Sammelaktion einer Lerngruppe zuweisen. */
export function SubgroupsPage() {
  const model = useModel();
  const data = useStore((s) => s.data);
  const upsert = useStore((s) => s.upsert);
  const audit = useStore((s) => s.audit);
  const toast = useToast();
  const classes = useMemo(() => [...data.classes].sort(classSort), [data.classes]);
  const [classIds, setClassIds] = useState<string[]>([]);
  const [attr, setAttr] = useState(data.attributeDefs[0]?.key ?? '');
  const [value, setValue] = useState('');
  const [target, setTarget] = useState<'existing' | 'new'>('existing');
  const [groupId, setGroupId] = useState('');
  const [newName, setNewName] = useState('');
  const [newSubject, setNewSubject] = useState(data.subjects.find((s) => s.groupMode === 'subgroup')?.id ?? data.subjects[0]?.id ?? '');
  const [newHours, setNewHours] = useState(2);
  const [maxSize, setMaxSize] = useState(0); // 0 = nicht teilen
  const patch = useStore((s) => s.patch);
  const [replace, setReplace] = useState(true);

  const def = data.attributeDefs.find((a) => a.key === attr);
  const matches = useMemo(() => filterStudents(data, classIds, attr, value), [data, classIds, attr, value]);
  const subgroups = data.groups.filter((g) => !g.classId);

  const toggleClass = (id: string) => setClassIds((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));

  const assign = () => {
    if (!matches.length) return toast('Keine Schüler im Filter.', 'bad');
    if (def?.sensitive) audit(`Sammelzuweisung nach sensiblem Attribut „${def.label}“ (${matches.length} Schüler)`);
    const ids = matches.map((s) => s.id);
    if (target === 'new') {
      if (!newName.trim()) return toast('Name für die neue Lerngruppe fehlt.', 'bad');
      const parts = maxSize > 0 ? Math.ceil(ids.length / maxSize) : 1;
      if (parts > 1) {
        // gleich große Teile A, B, … (z. B. Religion eines Jahrgangs über der Raumkapazität)
        const created = Array.from({ length: parts }, (_, k) => ({
          id: uid('grp'),
          name: `${newName.trim()} ${String.fromCharCode(65 + k)}`,
          subjectId: newSubject,
          teacherIds: [],
          weeklyHours: newHours,
          studentIds: ids.filter((_, i) => i % parts === k),
        }));
        patch({ groups: [...data.groups, ...created] });
        setGroupId(created[0].id);
        toast(`${parts} Lerngruppen angelegt (${created.map((g) => `${g.name}: ${g.studentIds.length}`).join(', ')}). Alle in dieselbe Schiene koppeln.`, 'ok');
      } else {
        const id = uid('grp');
        upsert('groups', { id, name: newName.trim(), subjectId: newSubject, teacherIds: [], weeklyHours: newHours, studentIds: ids });
        setGroupId(id);
        toast(`Lerngruppe „${newName.trim()}“ mit ${ids.length} Schülern angelegt.`, 'ok');
      }
      setTarget('existing');
    } else {
      const g = data.groups.find((x) => x.id === groupId);
      if (!g) return toast('Ziel-Lerngruppe wählen.', 'bad');
      const studentIds = replace ? ids : [...new Set([...g.studentIds, ...ids])];
      upsert('groups', { ...g, studentIds });
      toast(`${g.name}: jetzt ${studentIds.length} Schüler.`, 'ok');
    }
  };

  return (
    <div className="stack stack--lg">
      <p className="muted small" style={{ maxWidth: '70ch' }}>
        Für Religion/Ethik, Wahlpflicht oder Förderkurse: Schüler mehrerer Klassen nach Attribut filtern und gesammelt einer Lerngruppe zuweisen. Teilgruppen, die gleichzeitig stattfinden müssen, werden anschließend unter „Schienen“ gekoppelt.
      </p>
      <div className="hero-grid">
        <div className="panel">
          <div className="panel__head">
            <h3>
              <Filter size={16} style={{ verticalAlign: '-3px' }} /> Schüler filtern
            </h3>
            <Pill kind="accent">{matches.length} Treffer</Pill>
          </div>
          <div className="panel__body stack">
            <Field label="Klassen (keine Auswahl = alle)">
              <div className="wrap">
                {classes.map((c) => (
                  <button key={c.id} className={`btn btn--sm ${classIds.includes(c.id) ? 'btn--primary' : ''}`} onClick={() => toggleClass(c.id)} aria-pressed={classIds.includes(c.id)}>
                    {c.name}
                  </button>
                ))}
              </div>
            </Field>
            <div className="form-grid">
              <Field label="Attribut">
                <select className="select" value={attr} onChange={(e) => { setAttr(e.target.value); setValue(''); }}>
                  <option value="">– ohne Attribut –</option>
                  {data.attributeDefs.map((a) => (
                    <option key={a.key} value={a.key}>
                      {a.label}
                      {a.sensitive ? ' (sensibel)' : ''}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Wert">
                <select className="select" value={value} onChange={(e) => setValue(e.target.value)} disabled={!attr}>
                  <option value="">– alle –</option>
                  {def?.options.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <div className="small muted" style={{ maxHeight: 180, overflow: 'auto' }}>
              {matches.slice(0, 60).map((s) => (
                <div key={s.id}>
                  {s.lastName}, {s.firstName} <span className="faint">({model.classById.get(s.classId)?.name})</span>
                </div>
              ))}
              {matches.length > 60 && <div>… und {matches.length - 60} weitere</div>}
            </div>
          </div>
        </div>
        <div className="panel">
          <div className="panel__head">
            <h3>
              <UserPlus size={16} style={{ verticalAlign: '-3px' }} /> Zuweisen
            </h3>
          </div>
          <div className="panel__body stack">
            <div className="segmented">
              <button aria-pressed={target === 'existing'} onClick={() => setTarget('existing')}>
                Bestehende Lerngruppe
              </button>
              <button aria-pressed={target === 'new'} onClick={() => setTarget('new')}>
                Neue Lerngruppe
              </button>
            </div>
            {target === 'existing' ? (
              <>
                <Field label="Lerngruppe (nur Teilgruppen)">
                  <select className="select" value={groupId} onChange={(e) => setGroupId(e.target.value)}>
                    <option value="">– wählen –</option>
                    {subgroups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name} · {model.subjectById.get(g.subjectId)?.short} · {g.studentIds.length} Schüler
                      </option>
                    ))}
                  </select>
                </Field>
                <label className="row small" style={{ gap: 6 }}>
                  <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} /> bisherige Mitglieder ersetzen (sonst hinzufügen)
                </label>
              </>
            ) : (
              <div className="form-grid">
                <Field label="Name">
                  <input className="input" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="z. B. Reli ev Jg7" />
                </Field>
                <Field label="Fach">
                  <select className="select" value={newSubject} onChange={(e) => setNewSubject(e.target.value)}>
                    {data.subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Wochenstunden">
                  <input type="number" className="input" value={newHours} min={1} max={10} onChange={(e) => setNewHours(Number(e.target.value))} />
                </Field>
                <Field label="Max. Schüler je Gruppe" hint="0 = nicht teilen; sonst entstehen Gruppen A, B, … (für dieselbe Schiene)">
                  <input type="number" className="input" value={maxSize} min={0} max={60} onChange={(e) => setMaxSize(Number(e.target.value))} />
                </Field>
              </div>
            )}
            <div>
              <button className="btn btn--primary" onClick={assign} disabled={!matches.length}>
                {matches.length} Schüler zuweisen
              </button>
            </div>
          </div>
        </div>
      </div>
      <div className="panel">
        <div className="panel__head">
          <h3>Teilgruppen im Überblick</h3>
        </div>
        <div className="panel__body panel__body--flush table-wrap">
          <table className="table table--dense">
            <thead>
              <tr>
                <th>Lerngruppe</th>
                <th>Fach</th>
                <th className="num">Schüler</th>
                <th>Klassen</th>
                <th>Lehrkraft</th>
                <th>Schiene</th>
              </tr>
            </thead>
            <tbody>
              {subgroups.map((g) => (
                <tr key={g.id}>
                  <td>{g.name}</td>
                  <td>{model.subjectById.get(g.subjectId)?.name}</td>
                  <td className="num">{g.studentIds.length}</td>
                  <td className="small muted">{(model.groupClasses.get(g.id) ?? []).map((c) => model.classById.get(c)?.name).join(', ')}</td>
                  <td className="small">{g.teacherIds.map((t) => model.teacherById.get(t)?.short).join('/') || <span className="muted">–</span>}</td>
                  <td className="small muted">{g.bandId ? model.bandById.get(g.bandId)?.name : '–'}</td>
                </tr>
              ))}
              {!subgroups.length && (
                <tr>
                  <td colSpan={6} className="muted">
                    Noch keine Teilgruppen.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
