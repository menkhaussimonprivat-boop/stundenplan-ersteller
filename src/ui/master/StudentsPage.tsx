import { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2, Download, Upload } from 'lucide-react';
import { useStore, uid } from '../../store/store';
import { TRACK_KEY, type Student } from '../../domain/types';
import { gradeTracks } from '../../domain/tracks';
import { studentsFromCsv, studentsToCsv } from '../../domain/exports';
import { isSummary } from '../../domain/headcount';
import { HeadcountTable } from './HeadcountTable';
import { CalcTh, InputGuide } from '../kinds';
import { ConfirmDialog, EmptyState, Pill, Segmented, TextInput, classSort, downloadText, readFileText, useToast } from '../common';

export function StudentsPage() {
  const data = useStore((s) => s.data);
  const [view, setView] = useState<'zahlen' | 'liste'>(() => (data.students.length ? 'liste' : 'zahlen'));
  return (
    <div className="stack stack--lg">
      <InputGuide
        items={{
          input: 'Je Klasse entweder nur Zahlen (Schüler gesamt, davon weiblich, evangelisch, …) oder eine Liste mit Namen. Du kannst beides mischen.',
          calc: 'Gruppengrößen, passende Räume und Schüler ohne Angabe. Bei einer Namensliste zählt die App die Zahlen selbst.',
        }}
      />
      <Segmented
        value={view}
        onChange={setView}
        options={[
          { value: 'zahlen', label: 'Zahlen pro Klasse' },
          { value: 'liste', label: `Liste mit Namen (${data.students.length})` },
        ]}
      />
      {view === 'zahlen' ? <HeadcountTable /> : <StudentList />}
    </div>
  );
}

function StudentList() {
  const data = useStore((s) => s.data);
  const upsert = useStore((s) => s.upsert);
  const remove = useStore((s) => s.remove);
  const patch = useStore((s) => s.patch);
  const audit = useStore((s) => s.audit);
  const toast = useToast();
  const [classId, setClassId] = useState('');
  const [q, setQ] = useState('');
  const [del, setDel] = useState<Student | null>(null);
  const [showSensitive, setShowSensitive] = useState(false);
  // Klassen mit Sammelangabe führen keine Namen
  const classes = useMemo(() => data.classes.filter((c) => !isSummary(c)).sort(classSort), [data.classes]);
  const groupsOf = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const g of data.groups) if (!g.classId) for (const sid of g.studentIds) m.set(sid, [...(m.get(sid) ?? []), g.name]);
    return m;
  }, [data.groups]);

  useEffect(() => {
    if (showSensitive) audit('Sensible Schülerattribute eingeblendet (Art. 9 DSGVO)');
  }, [showSensitive, audit]);

  const list = useMemo(
    () =>
      data.students
        .filter((s) => (!classId || s.classId === classId) && (!q || `${s.lastName} ${s.firstName}`.toLowerCase().includes(q.toLowerCase())))
        .sort((a, b) => classSort(data.classes.find((c) => c.id === a.classId) ?? { grade: 0, name: '' }, data.classes.find((c) => c.id === b.classId) ?? { grade: 0, name: '' }) || a.lastName.localeCompare(b.lastName) || a.firstName.localeCompare(b.firstName))
        .slice(0, 400),
    [data.students, data.classes, classId, q],
  );
  const set = (s: Student, p: Partial<Student>) => upsert('students', { ...s, ...p });
  /** Zweig steht für die ganze Klasse fest, oder der Jahrgang hat keine Zweige: je Schüler nichts einzutragen */
  const fixedTrack = (s: Student) => {
    const cls = data.classes.find((c) => c.id === s.classId);
    return cls && gradeTracks(data, cls.grade).length ? cls.track : '';
  };
  const visibleAttrs = data.attributeDefs.filter((a) => showSensitive || !a.sensitive);

  const importCsv = async () => {
    const f = await readFileText('.csv,.txt,text/csv');
    if (!f) return;
    const res = studentsFromCsv(data, f.text, uid);
    if (res.errors.length && !res.students.length) return toast(res.errors.join(' '), 'bad');
    const summary = new Set(data.classes.filter(isSummary).map((c) => c.id));
    const students = res.students.filter((s) => !summary.has(s.classId));
    const skipped = res.students.length - students.length;
    if (!students.length) return toast('Nichts importiert: Diese Klassen sind auf „nur Zahlen“ gestellt und führen keine Namen.', 'bad');
    patch({ classes: [...data.classes, ...res.newClasses], students: [...data.students, ...students] });
    toast(`${students.length} Schüler importiert${skipped ? `, ${skipped} nicht (Klassen mit „nur Zahlen“)` : ''}${res.newClasses.length ? `, ${res.newClasses.length} neue Klassen` : ''}${res.errors.length ? `, ${res.errors.length} Zeilen übersprungen` : ''}.`, 'ok');
  };

  if (!classes.length)
    return data.classes.length ? (
      <EmptyState title="Alle Klassen sind auf „nur Zahlen“ gestellt" text="Es werden keine Namen gespeichert. Unter „Zahlen pro Klasse“ kannst du einzelne Klassen auf eine Namensliste umstellen." />
    ) : (
      <EmptyState title="Noch keine Klassen" text="Lege zuerst Klassen an oder importiere eine CSV-Liste, dann entstehen die Klassen automatisch." action={<button className="btn" onClick={importCsv}><Upload /> CSV importieren</button>} />
    );

  return (
    <div className="stack">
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
          <input className="input input--inline" placeholder="Name suchen…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Suchen" />
          <span className="muted small">{data.students.length} Schüler</span>
          <label className="row small" style={{ gap: 6 }}>
            <input type="checkbox" checked={showSensitive} onChange={(e) => setShowSensitive(e.target.checked)} /> sensible Merkmale anzeigen
          </label>
        </div>
        <div className="row">
          <button className="btn" onClick={importCsv}>
            <Upload /> CSV importieren
          </button>
          <button className="btn" onClick={() => downloadText('schueler.csv', studentsToCsv(data), 'text/csv')}>
            <Download /> CSV
          </button>
          <button className="btn btn--primary" onClick={() => classes[0] && upsert('students', { id: uid('s'), firstName: 'Vorname', lastName: 'Nachname', classId: classId || classes[0].id, attributes: {} })} disabled={!classes.length}>
            <Plus /> Schüler
          </button>
        </div>
      </div>
      <div className="callout small">
        Merkmale wie Religion/Ethik fallen unter Art. 9 DSGVO. Sie sind standardmäßig ausgeblendet, das Einblenden wird im Audit-Log (Einstellungen) protokolliert, und Lehrkräfte sehen nur die Teilnehmerlisten ihrer eigenen Kurse. CSV-Spalten für den Import: <span className="kbd">Nachname;Vorname;Klasse;{data.attributeDefs.map((a) => a.key).join(';')}</span>
      </div>
      <div className="panel panel__body--flush table-wrap" style={{ maxHeight: '65vh', overflow: 'auto' }}>
        <table className="table table--dense">
          <thead>
            <tr>
              <th>Nachname</th>
              <th>Vorname</th>
              <th>Klasse</th>
              {visibleAttrs.map((a) => (
                <th key={a.key}>{a.label}</th>
              ))}
              <CalcTh>Kurse</CalcTh>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {list.map((s) => (
              <tr key={s.id}>
                <td>
                  <TextInput value={s.lastName} onCommit={(v) => set(s, { lastName: v })} />
                </td>
                <td>
                  <TextInput value={s.firstName} onCommit={(v) => set(s, { firstName: v })} />
                </td>
                <td>
                  <select className="select" value={s.classId} onChange={(e) => set(s, { classId: e.target.value })}>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </td>
                {visibleAttrs.map((a) => a.key === TRACK_KEY && fixedTrack(s) !== undefined ? (
                  <td key={a.key} className="small calc" title="Gilt für die ganze Klasse (Stundentafel)">{fixedTrack(s) || '–'}</td>
                ) : (
                  <td key={a.key}>
                    <select className="select" value={s.attributes[a.key] ?? ''} onChange={(e) => set(s, { attributes: { ...s.attributes, [a.key]: e.target.value } })}>
                      <option value="">–</option>
                      {a.options.map((o) => (
                        <option key={o} value={o}>
                          {o}
                        </option>
                      ))}
                    </select>
                  </td>
                ))}
                <td className="small calc">
                  <div className="wrap">
                    {(groupsOf.get(s.id) ?? []).map((g) => (
                      <Pill key={g}>{g}</Pill>
                    ))}
                  </div>
                </td>
                <td>
                  <button className="btn btn--ghost btn--icon btn--sm" onClick={() => setDel(s)} aria-label="Löschen">
                    <Trash2 />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {list.length === 400 && <div className="panel__body small muted">Nur die ersten 400 Treffer werden angezeigt – bitte filtern.</div>}
      </div>
      {del && <ConfirmDialog title={`${del.firstName} ${del.lastName} löschen?`} danger confirmLabel="Löschen" text="Der Schüler wird aus allen Kursen entfernt." onCancel={() => setDel(null)} onConfirm={() => { remove('students', del.id); setDel(null); }} />}
    </div>
  );
}
