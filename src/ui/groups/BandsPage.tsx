import { useMemo, useState } from 'react';
import { Plus, Trash2, Link2 } from 'lucide-react';
import { useStore, uid } from '../../store/store';
import { useModel } from '../hooks';
import { checkBands } from '../../domain/checks';
import type { ParallelBand } from '../../domain/types';
import { ConfirmDialog, Pill, TextInput, useToast } from '../common';
import { InputGuide, KindTag } from '../kinds';

/** FR-B3 Kopplungs-Manager und FR-B4 Vollständigkeits-Check. */
export function BandsPage() {
  const model = useModel();
  const data = useStore((s) => s.data);
  const upsert = useStore((s) => s.upsert);
  const remove = useStore((s) => s.remove);
  const patch = useStore((s) => s.patch);
  const toast = useToast();
  const [del, setDel] = useState<ParallelBand | null>(null);
  const checks = useMemo(() => new Map(checkBands(model).map((c) => [c.bandId, c])), [model]);

  const setGroups = (band: ParallelBand, groupIds: string[]) => {
    const removed = band.groupIds.filter((g) => !groupIds.includes(g));
    patch({
      bands: data.bands.map((b) => (b.id === band.id ? { ...b, groupIds } : b)),
      groups: data.groups.map((g) => (groupIds.includes(g.id) ? { ...g, bandId: band.id } : removed.includes(g.id) ? { ...g, bandId: undefined } : g)),
    });
  };
  const add = () => {
    const b: ParallelBand = { id: uid('band'), name: 'Neue Schiene', groupIds: [] };
    upsert('bands', b);
  };
  const free = data.groups.filter((g) => !g.classId && !g.bandId);

  return (
    <div className="stack stack--lg">
      <div className="row row--between">
        <InputGuide
          items={{
            input: 'Welche Teilgruppen gleichzeitig laufen, zum Beispiel Religion evangelisch, katholisch und Ethik eines Jahrgangs. Die App verschiebt sie dann immer gemeinsam (HC-06).',
            calc: 'Ob jeder Schüler der beteiligten Klassen genau eine Gruppe hat.',
          }}
        />
        <button className="btn btn--primary" onClick={add}>
          <Plus /> Schiene
        </button>
      </div>
      {data.bands.length === 0 && <div className="callout">Noch keine Schiene. Lege zuerst Teilgruppen an (z. B. Religion katholisch / evangelisch / Ethik eines Jahrgangs) und koppel sie dann hier.</div>}
      <div className="hero-grid">
        {data.bands.map((band) => {
          const c = checks.get(band.id);
          const groups = band.groupIds.map((g) => model.groupById.get(g)).filter((g) => !!g);
          const hours = model.units.filter((u) => u.bandId === band.id).reduce((n, u) => n + u.length, 0);
          return (
            <div key={band.id} className="panel">
              <div className="panel__head">
                <div className="row" style={{ gap: 8 }}>
                  <Link2 size={16} />
                  <TextInput value={band.name} onCommit={(v) => upsert('bands', { ...band, name: v })} style={{ width: 200 }} />
                </div>
                <div className="row">
                  {c?.hoursMismatch ? <Pill kind="warn">{hours} h/Woche, ungleich</Pill> : <Pill>{hours} h/Woche</Pill>}
                  <button className="btn btn--ghost btn--icon btn--sm" onClick={() => setDel(band)} aria-label="Löschen">
                    <Trash2 />
                  </button>
                </div>
              </div>
              <div className="panel__body stack">
                {groups.some((g) => g.track) && <p className="small muted">Kurse desselben Zweigs laufen nacheinander, die der anderen Zweige gleichzeitig.</p>}
                {c?.hoursMismatch && <div className="callout callout--warn small">Die Gruppen haben unterschiedlich viele Stunden. In den übrigen Stunden haben die anderen frei.</div>}
                <div className="stack" style={{ gap: 4 }}>
                  {groups.map((g) => (
                    <div key={g.id} className="row row--between small">
                      <span>
                        <span className="swatch" style={{ background: model.subjectById.get(g.subjectId)?.color }} /> <b>{g.name}</b> · {model.groupSize.get(g.id) ?? 0} Schüler · {g.weeklyHours} h · {g.teacherIds.map((t) => model.teacherById.get(t)?.short).join('/') || <span style={{ color: 'var(--bad)' }}>keine Lehrkraft</span>}
                      </span>
                      <button className="btn btn--ghost btn--sm" onClick={() => setGroups(band, band.groupIds.filter((x) => x !== g.id))}>
                        lösen
                      </button>
                    </div>
                  ))}
                  <select
                    className="select select--sm"
                    value=""
                    onChange={(e) => {
                      if (!e.target.value) return;
                      setGroups(band, [...band.groupIds, e.target.value]);
                      toast('Gruppe gekoppelt.', 'ok');
                    }}
                    aria-label="Gruppe koppeln"
                  >
                    <option value="">+ Teilgruppe koppeln…</option>
                    {free.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name} ({model.subjectById.get(g.subjectId)?.short}, {g.weeklyHours} h)
                      </option>
                    ))}
                  </select>
                </div>
                {c && (
                  <div className="stack" style={{ gap: 4 }}>
                    <div className="aside__title"><KindTag kind="calc" /> Vollständigkeit · Klassen {c.classIds.map((id) => model.classById.get(id)?.name).join(', ') || '–'}</div>
                    {c.unassigned.length === 0 && c.double.length === 0 && c.over.length === 0 && c.classIds.length > 0 && <div className="callout callout--ok small">{groups.some((g) => g.track) ? 'Alle Schüler der beteiligten Klassen haben genau einen Zweig.' : 'Alle Schüler der beteiligten Klassen, die eines dieser Fächer haben, sind genau einer Gruppe zugewiesen.'}</div>}
                    {c.unassigned.map((u) => (
                      <div key={u.classId} className="callout callout--warn small">
                        <b>{model.classById.get(u.classId)?.name}</b>: {u.count} ohne Gruppe{u.students.length > 0 && ' – '}{u.students.slice(0, 6).map((s) => `${s.lastName} ${s.firstName[0]}.`).join(', ')}
                        {u.students.length > 6 ? ` … (+${u.students.length - 6})` : ''}
                      </div>
                    ))}
                    {c.over.map((o) => (
                      <div key={o.classId} className="callout callout--bad small">
                        <b>{model.classById.get(o.classId)?.name}</b>: {o.count} Plätze mehr vergeben, als die Klasse Schüler hat
                      </div>
                    ))}
                    {c.double.map((d) => (
                      <div key={d.student.id} className="callout callout--bad small">
                        {d.student.firstName} {d.student.lastName} ist in {d.groupIds.map((g) => model.groupById.get(g)?.name).join(' und ')}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
      {del && <ConfirmDialog title={`Schiene ${del.name} auflösen?`} danger confirmLabel="Auflösen" text="Die Gruppen bleiben bestehen und werden wieder einzeln geplant. Platzierte Schienen-Stunden werden aus den Entwürfen entfernt." onCancel={() => setDel(null)} onConfirm={() => { remove('bands', del.id); setDel(null); }} />}
    </div>
  );
}
