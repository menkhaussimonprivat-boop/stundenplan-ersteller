import { useMemo, useState } from 'react';
import { Plus, Copy, Trash2, Radio, GitCompare } from 'lucide-react';
import { useStore } from '../../store/store';
import { useModel } from '../hooks';
import { validatePlan } from '../../domain/validate';
import { fmtSlot, unitLabel } from '../../domain/model';
import { ConfirmDialog, Pill, TextInput, useToast } from '../common';

export function ScenariosPage() {
  const model = useModel();
  const data = useStore((s) => s.data);
  const st = useStore();
  const toast = useToast();
  const [compareA, setA] = useState(data.activeScenarioId);
  const [compareB, setB] = useState(data.scenarios.find((s) => s.id !== data.activeScenarioId)?.id ?? data.activeScenarioId);
  const [confirmLive, setConfirmLive] = useState<string | null>(null);
  const [del, setDel] = useState<string | null>(null);

  const reports = useMemo(() => new Map(data.scenarios.map((s) => [s.id, validatePlan(model, s.placements)])), [data.scenarios, model]);

  const diff = useMemo(() => {
    const a = data.scenarios.find((s) => s.id === compareA);
    const b = data.scenarios.find((s) => s.id === compareB);
    if (!a || !b) return [];
    const ma = new Map(a.placements.map((p) => [p.unitId, p]));
    const mb = new Map(b.placements.map((p) => [p.unitId, p]));
    const out: { unitId: string; a?: string; b?: string }[] = [];
    for (const u of model.units) {
      const pa = ma.get(u.id);
      const pb = mb.get(u.id);
      const sa = pa ? fmtSlot(pa.day, pa.period, u.length) : undefined;
      const sb = pb ? fmtSlot(pb.day, pb.period, u.length) : undefined;
      const ra = pa ? Object.values(pa.rooms).join(',') : '';
      const rb = pb ? Object.values(pb.rooms).join(',') : '';
      if (sa !== sb || ra !== rb) out.push({ unitId: u.id, a: sa ? `${sa}${ra ? ` · ${Object.values(pa!.rooms).map((r) => model.roomById.get(r)?.name).join('/')}` : ''}` : undefined, b: sb ? `${sb}${rb ? ` · ${Object.values(pb!.rooms).map((r) => model.roomById.get(r)?.name).join('/')}` : ''}` : undefined });
    }
    return out;
  }, [compareA, compareB, data.scenarios, model]);

  const goLive = (id: string) => {
    st.setLiveScenario(id);
    st.audit(`Szenario „${data.scenarios.find((s) => s.id === id)?.name}“ live geschaltet`);
    toast('Live geschaltet – Lehrkräfte und Schüler sehen jetzt diesen Plan.', 'ok');
  };

  return (
    <div className="stack stack--lg">
      <div className="row row--between">
        <p className="muted small" style={{ maxWidth: '70ch' }}>
          Mehrere Plan-Varianten lassen sich parallel halten und vergleichen. Erst die Freigabe („Live schalten“) macht einen Entwurf für Lehrkräfte und Schüler sichtbar. Der aktive Entwurf ist der, den das Planungs-Board bearbeitet.
        </p>
        <button className="btn btn--primary" onClick={() => { st.addScenario(`Entwurf ${data.scenarios.length + 1}`); toast('Leeren Entwurf angelegt und aktiviert.', 'ok'); }}>
          <Plus /> Neuer Entwurf
        </button>
      </div>
      <div className="panel panel__body--flush table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Entwurf</th>
              <th>Status</th>
              <th className="num">platziert</th>
              <th className="num">hart</th>
              <th className="num">Strafpunkte</th>
              <th>angelegt</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {data.scenarios.map((sc) => {
              const r = reports.get(sc.id)!;
              const active = sc.id === data.activeScenarioId;
              const live = sc.id === data.liveScenarioId;
              return (
                <tr key={sc.id}>
                  <td>
                    <TextInput value={sc.name} onCommit={(v) => st.renameScenario(sc.id, v)} style={{ width: 220 }} />
                  </td>
                  <td>
                    <div className="row" style={{ gap: 4 }}>
                      {live && <Pill kind="live">live</Pill>}
                      {active ? <Pill kind="accent">aktiv im Board</Pill> : <button className="btn btn--sm" onClick={() => st.setActiveScenario(sc.id)}>aktivieren</button>}
                    </div>
                  </td>
                  <td className="num">
                    {r.placed}/{model.units.length}
                  </td>
                  <td className="num" style={{ color: r.hard ? 'var(--bad)' : 'var(--ok)' }}>
                    {r.hard}
                  </td>
                  <td className="num">{r.soft}</td>
                  <td className="small muted">{new Date(sc.createdAt).toLocaleDateString('de-DE')}</td>
                  <td>
                    <div className="row" style={{ gap: 4, justifyContent: 'flex-end' }}>
                      {!live && (
                        <button className="btn btn--sm" onClick={() => (r.hard > 0 || r.unplaced > 0 ? setConfirmLive(sc.id) : goLive(sc.id))} title="Für Lehrkräfte und Schüler freigeben">
                          <Radio /> Live schalten
                        </button>
                      )}
                      <button className="btn btn--ghost btn--icon btn--sm" onClick={() => { st.duplicateScenario(sc.id); toast('Kopie angelegt und aktiviert.', 'ok'); }} aria-label="Duplizieren" title="Duplizieren">
                        <Copy />
                      </button>
                      <button className="btn btn--ghost btn--icon btn--sm" onClick={() => setDel(sc.id)} disabled={data.scenarios.length <= 1} aria-label="Löschen" title="Löschen">
                        <Trash2 />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="panel">
        <div className="panel__head">
          <h3>
            <GitCompare size={16} style={{ verticalAlign: '-3px' }} /> Vergleich
          </h3>
          <div className="row">
            <select className="select" style={{ width: 'auto' }} value={compareA} onChange={(e) => setA(e.target.value)} aria-label="Entwurf A">
              {data.scenarios.map((s) => (
                <option key={s.id} value={s.id}>
                  A: {s.name}
                </option>
              ))}
            </select>
            <select className="select" style={{ width: 'auto' }} value={compareB} onChange={(e) => setB(e.target.value)} aria-label="Entwurf B">
              {data.scenarios.map((s) => (
                <option key={s.id} value={s.id}>
                  B: {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="panel__body stack">
          <div className="row" style={{ gap: 18 }}>
            {[compareA, compareB].map((id, i) => {
              const r = reports.get(id);
              return r ? (
                <div key={i} className="row" style={{ gap: 10 }}>
                  <b>{i === 0 ? 'A' : 'B'}</b>
                  <Pill>{r.placed} platziert</Pill>
                  <Pill kind={r.hard ? 'bad' : 'ok'}>{r.hard} hart</Pill>
                  <Pill kind="warn">{r.soft} Strafpunkte</Pill>
                </div>
              ) : null;
            })}
            <span className="muted small">{diff.length} Einheiten unterscheiden sich</span>
          </div>
          {diff.length > 0 && (
            <div className="table-wrap" style={{ maxHeight: 320, overflow: 'auto' }}>
              <table className="table table--dense">
                <thead>
                  <tr>
                    <th>Einheit</th>
                    <th>A</th>
                    <th>B</th>
                  </tr>
                </thead>
                <tbody>
                  {diff.slice(0, 200).map((d) => (
                    <tr key={d.unitId}>
                      <td>{unitLabel(model, model.unitById.get(d.unitId)!)}</td>
                      <td className="small">{d.a ?? <span className="muted">unverteilt</span>}</td>
                      <td className="small">{d.b ?? <span className="muted">unverteilt</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
      {confirmLive && (
        <ConfirmDialog
          title="Trotz offener Konflikte live schalten?"
          text={`Dieser Entwurf hat ${reports.get(confirmLive)?.hard ?? 0} harte Verstöße und ${reports.get(confirmLive)?.unplaced ?? 0} unverteilte Einheiten. Die Freigabe wird mit Warnflagge protokolliert.`}
          confirmLabel="Trotzdem live schalten"
          danger
          onCancel={() => setConfirmLive(null)}
          onConfirm={() => {
            goLive(confirmLive);
            st.audit('Live-Schaltung trotz harter Konflikte erzwungen');
            setConfirmLive(null);
          }}
        />
      )}
      {del && <ConfirmDialog title="Entwurf löschen?" danger confirmLabel="Löschen" text="Der Entwurf wird unwiderruflich entfernt." onCancel={() => setDel(null)} onConfirm={() => { st.deleteScenario(del); setDel(null); }} />}
    </div>
  );
}
