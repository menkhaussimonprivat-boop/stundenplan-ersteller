import { useMemo, useState } from 'react';
import { Plus, Trash2, ChevronDown, ChevronRight, Upload, Download } from 'lucide-react';
import { useStore, uid } from '../../store/store';
import { DAY_SHORT, slotKey, type AvailabilityState, type Teacher, type TimeGrid } from '../../domain/types';
import { useModel } from '../hooks';
import { checkTeachers } from '../../domain/checks';
import { ConfirmDialog, NumberInput, Pill, TextInput, downloadText, readFileText, useToast } from '../common';
import { teachersFromCsv, teachersToCsv } from '../../domain/exports';
import { CalcTh, InputGuide } from '../kinds';


export const TEACHER_STATES = ['preferred_free', 'blocked'] as const;

/** Wochen-Matrix zum Anklicken. `states` sind die wählbaren Zustände neben „verfügbar“, Räume kennen nur „gesperrt“. */
export function AvailabilityMatrix<S extends AvailabilityState>({ grid, value, onChange, readOnly, states }: { grid: TimeGrid; value: Record<string, S>; onChange?: (v: Record<string, S>) => void; readOnly?: boolean; states: readonly (S | 'blocked')[] }) {
  const CYCLE = [undefined, ...states] as (S | undefined)[];
  const cycle = (key: string) => {
    if (readOnly || !onChange) return;
    const cur = value[key];
    const next = CYCLE[(CYCLE.indexOf(cur) + 1) % CYCLE.length];
    const v = { ...value };
    if (next) v[key] = next;
    else delete v[key];
    onChange(v);
  };
  const setDay = (d: number, state: S | undefined) => {
    if (readOnly || !onChange) return;
    const v = { ...value };
    for (const p of grid.periods) {
      const k = slotKey(d, p.index);
      if (state) v[k] = state;
      else delete v[k];
    }
    onChange(v);
  };
  return (
    <div className="stack" style={{ gap: 6 }}>
      <div className="avail" style={{ '--days': grid.days.length } as React.CSSProperties}>
        <div />
        {grid.days.map((d) => (
          <button key={d} className="avail__head btn btn--ghost btn--sm" style={{ padding: 0 }} title="Klick: ganzen Tag sperren / freigeben" onClick={() => setDay(d, grid.periods.every((p) => value[slotKey(d, p.index)] === 'blocked') ? undefined : ('blocked' as S))} disabled={readOnly}>
            {DAY_SHORT[d]}
          </button>
        ))}
        {grid.periods.map((p) => (
          <div key={p.index} style={{ display: 'contents' }}>
            <div className="avail__period num">{p.index}.</div>
            {grid.days.map((d) => {
              const k = slotKey(d, p.index);
              const st = value[k];
              return (
                <button
                  key={k}
                  type="button"
                  className={`avail__cell ${st ? `avail__cell--${st}` : ''} ${readOnly ? 'avail__cell--readonly' : ''}`}
                  title={`${DAY_SHORT[d]} ${p.index}. Std.: ${st === 'blocked' ? 'gesperrt' : st === 'preferred_free' ? 'Wunschfrei' : 'verfügbar'}`}
                  onClick={() => cycle(k)}
                  aria-label={`${DAY_SHORT[d]} ${p.index}. Stunde`}
                />
              );
            })}
          </div>
        ))}
      </div>
      <div className="legend">
        <span>
          <i style={{ background: 'var(--ok-soft)' }} /> verfügbar
        </span>
        {(states as readonly AvailabilityState[]).includes('preferred_free') && (
          <span>
            <i style={{ background: 'var(--warn-soft)', borderColor: 'var(--warn)' }} /> Wunschfrei (weich)
          </span>
        )}
        <span>
          <i style={{ background: 'var(--bad-soft)', borderColor: 'var(--bad)' }} /> gesperrt (hart)
        </span>
        {!readOnly && <span className="faint">Klick wechselt den Zustand, Klick auf den Tag sperrt alles.</span>}
      </div>
    </div>
  );
}

export function TeachersPage() {
  const model = useModel();
  const teachers = useStore((s) => s.data.teachers);
  const subjects = useStore((s) => s.data.subjects);
  const settings = useStore((s) => s.data.settings);
  const grid = useStore((s) => s.data.grid);
  const upsert = useStore((s) => s.upsert);
  const remove = useStore((s) => s.remove);
  const patch = useStore((s) => s.patch);
  const data = useStore((s) => s.data);
  const toast = useToast();
  const [open, setOpen] = useState<string | null>(null);
  const [del, setDel] = useState<Teacher | null>(null);
  const [q, setQ] = useState('');
  const checks = useMemo(() => new Map(checkTeachers(model).map((c) => [c.teacherId, c])), [model]);
  const list = useMemo(() => [...teachers].filter((t) => !q || t.name.toLowerCase().includes(q.toLowerCase()) || t.short.toLowerCase().includes(q.toLowerCase())).sort((a, b) => a.name.localeCompare(b.name)), [teachers, q]);

  const set = (t: Teacher, p: Partial<Teacher>) => upsert('teachers', { ...t, ...p });
  const add = () => {
    const t: Teacher = { id: uid('t'), name: 'Neue Lehrkraft', short: 'NEU', deputat: settings.fullTimeDeputat, subjectIds: [], availability: {} };
    upsert('teachers', t);
    setOpen(t.id);
  };

  return (
    <div className="stack">
      <InputGuide
        items={{
          input: 'Name, Kürzel, Deputat und Fächer. Sperrzeiten und Wunschfrei trägst du ein, wenn du eine Zeile mit dem Pfeil links aufklappst.',
          calc: 'Wie viele Stunden schon zugewiesen sind und ob das Deputat überschritten ist.',
        }}
      />
      <div className="row row--between">
        <div className="row">
          <input className="input input--inline" placeholder="Suchen…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Lehrkräfte durchsuchen" />
          <span className="muted small">
            {teachers.length} Lehrkräfte · Vollzeit = {settings.fullTimeDeputat} h · Teilzeit unter {Math.round(settings.partTimeThreshold * 100)} % erhält bevorzugt einen freien Tag (SC-05)
          </span>
        </div>
        <div className="row">
          <button
            className="btn"
            onClick={async () => {
              const f = await readFileText('.csv,.txt,text/csv');
              if (!f) return;
              const res = teachersFromCsv(data, f.text, uid);
              if (!res.teachers.length) return toast(res.errors.join(' ') || 'Keine Lehrkräfte gefunden.', 'bad');
              const unknown = res.teachers.filter((t) => t.subjectIds.length === 0).length;
              patch({ teachers: [...data.teachers, ...res.teachers] });
              toast(`${res.teachers.length} Lehrkräfte importiert${unknown ? `, ${unknown} ohne erkanntes Fach (Fächer vorher anlegen, Kürzel müssen übereinstimmen)` : ''}.`, unknown ? 'info' : 'ok');
            }}
            title="Spalten: Kürzel;Name;Deputat;Fächer (Fachkürzel, Komma-getrennt)"
          >
            <Upload /> CSV importieren
          </button>
          <button className="btn" onClick={() => downloadText('lehrkraefte.csv', teachersToCsv(data), 'text/csv')}>
            <Download /> CSV
          </button>
          <button className="btn btn--primary" onClick={add}>
            <Plus /> Lehrkraft
          </button>
        </div>
      </div>
      <div className="panel panel__body--flush table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th></th>
              <th>Kürzel</th>
              <th>Name</th>
              <th className="num">Deputat</th>
              <CalcTh num title="Summe der Wochenstunden aller zugewiesenen Lerngruppen">Zugewiesen</CalcTh>
              <th>Fächer (Lehrbefähigung)</th>
              <CalcTh title="Aus der Wochen-Matrix (Zeile aufklappen)">Sperren</CalcTh>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {list.map((t) => {
              const c = checks.get(t.id);
              const blocked = Object.values(t.availability).filter((v) => v === 'blocked').length;
              const wishes = Object.values(t.availability).filter((v) => v === 'preferred_free').length;
              const isOpen = open === t.id;
              return (
                <Row key={t.id}>
                  <tr>
                    <td>
                      <button className="btn btn--ghost btn--icon btn--sm" onClick={() => setOpen(isOpen ? null : t.id)} aria-label="Details">
                        {isOpen ? <ChevronDown /> : <ChevronRight />}
                      </button>
                    </td>
                    <td>
                      <TextInput value={t.short} onCommit={(v) => set(t, { short: v })} style={{ width: 64 }} />
                    </td>
                    <td>
                      <TextInput value={t.name} onCommit={(v) => set(t, { name: v })} />
                    </td>
                    <td className="num">
                      <NumberInput value={t.deputat} min={0} max={40} onCommit={(v) => set(t, { deputat: v })} style={{ width: 64 }} />
                    </td>
                    <td className="num calc">
                      {c ? (
                        <Pill kind={c.over ? 'bad' : c.assigned === 0 ? undefined : 'ok'} title="Summe der Wochenstunden aller zugewiesenen Lerngruppen">
                          {c.assigned} h{c.over ? ` (+${c.over})` : ''}
                        </Pill>
                      ) : null}
                    </td>
                    <td>
                      <div className="wrap">
                        {t.subjectIds.map((sid) => (
                          <span key={sid} className="pill" style={{ cursor: 'pointer' }} title="Entfernen" onClick={() => set(t, { subjectIds: t.subjectIds.filter((x) => x !== sid) })}>
                            {subjects.find((s) => s.id === sid)?.short ?? sid} ×
                          </span>
                        ))}
                        <select className="select select--sm" style={{ width: 80 }} value="" onChange={(e) => e.target.value && set(t, { subjectIds: [...t.subjectIds, e.target.value] })} aria-label="Fach hinzufügen">
                          <option value="">+ Fach</option>
                          {subjects.filter((s) => !t.subjectIds.includes(s.id)).map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                        </select>
                        {c?.unqualified.length ? <Pill kind="warn" title={c.unqualified.map((g) => g.name).join(', ')}>{c.unqualified.length} ohne Befähigung</Pill> : null}
                      </div>
                    </td>
                    <td className="small nowrap calc">
                      {blocked ? <span style={{ color: 'var(--bad)' }}>{blocked} gesperrt</span> : '–'}
                      {wishes ? <span style={{ color: 'var(--warn)' }}> · {wishes} Wunsch</span> : ''}
                    </td>
                    <td>
                      <button className="btn btn--ghost btn--icon btn--sm" onClick={() => setDel(t)} aria-label="Löschen">
                        <Trash2 />
                      </button>
                    </td>
                  </tr>
                  {isOpen && (
                    <tr>
                      <td colSpan={8} style={{ background: 'var(--surface-2)' }}>
                        <div className="row" style={{ gap: 24, alignItems: 'flex-start' }}>
                          <div>
                            <div className="aside__title">Wochen-Matrix: Verfügbarkeit</div>
                            <AvailabilityMatrix states={TEACHER_STATES} grid={grid} value={t.availability} onChange={(v) => set(t, { availability: v })} />
                          </div>
                          <div className="stack" style={{ flex: 1, minWidth: 220 }}>
                            <div className="aside__title">Notiz</div>
                            <TextInput value={t.note ?? ''} placeholder="z. B. Abordnung, Nebenamt…" onCommit={(v) => set(t, { note: v })} />
                            <div className="aside__title">Lerngruppen</div>
                            <div className="small">
                              {model.data.groups.filter((g) => g.teacherIds.includes(t.id)).map((g) => (
                                <div key={g.id} className="row row--between">
                                  <span>{g.name}</span>
                                  <span className="muted num">{g.weeklyHours} h</span>
                                </div>
                              ))}
                              {!model.data.groups.some((g) => g.teacherIds.includes(t.id)) && <span className="muted">Noch keine Lerngruppe zugewiesen.</span>}
                            </div>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </Row>
              );
            })}
          </tbody>
        </table>
      </div>
      {del && (
        <ConfirmDialog
          title={`${del.name} löschen?`}
          danger
          text="Die Lehrkraft wird aus allen Lerngruppen entfernt. Platzierte Stunden bleiben bestehen und werden dann ohne Lehrkraft geplant."
          confirmLabel="Löschen"
          onCancel={() => setDel(null)}
          onConfirm={() => {
            remove('teachers', del.id);
            setDel(null);
          }}
        />
      )}
    </div>
  );
}

function Row({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
