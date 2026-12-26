import { useMemo } from 'react';
import { Flame } from 'lucide-react';
import type { PlanModel } from '../../domain/model';
import { fmtSlot, unitLabel } from '../../domain/model';
import type { Placement, SlotRef } from '../../domain/types';
import { evaluateSlot, type PlacementMap } from '../../domain/validate';
import { applySwap, suggestSwaps } from '../../domain/swaps';
import { useStore } from '../../store/store';
import { Modal, useToast } from '../common';

interface Props {
  model: PlanModel;
  placements: Placement[];
  pmap: PlacementMap;
  unitId: string;
  target: SlotRef;
  onClose: () => void;
}

export function SwapAssistant({ model, placements, pmap, unitId, target, onClose }: Props) {
  const unit = model.unitById.get(unitId);
  const setPlacements = useStore((s) => s.setPlacements);
  const placeUnit = useStore((s) => s.placeUnit);
  const toast = useToast();
  const evalTarget = useMemo(() => (unit ? evaluateSlot(model, pmap, unit, target.day, target.period, { preferRooms: pmap.get(unitId)?.rooms }) : null), [model, pmap, unit, unitId, target]);
  const result = useMemo(() => suggestSwaps(model, pmap, unitId, target), [model, pmap, unitId, target]);
  if (!unit || !evalTarget) return null;
  const hard = evalTarget.reasons.filter((r) => r.level === 'hard');

  return (
    <Modal
      title={`${unitLabel(model, unit)} → ${fmtSlot(target.day, target.period, unit.length)}`}
      onClose={onClose}
      footer={
        <>
          <button
            className="btn btn--danger"
            onClick={() => {
              placeUnit(unitId, target.day, target.period, evalTarget.rooms, { forced: true });
              toast('Trotz Konflikt platziert – die Stunde trägt jetzt eine Warnflagge.', 'bad');
              onClose();
            }}
          >
            <Flame /> Trotzdem platzieren
          </button>
          <button className="btn" onClick={onClose}>
            Schließen
          </button>
        </>
      }
    >
      <div className="stack stack--lg">
        <div>
          <h3 style={{ marginBottom: 6 }}>Warum der Slot blockiert ist</h3>
          <div className="stack" style={{ gap: 2 }}>
            {hard.map((r, i) => (
              <div key={i} className="viol viol--hard" style={{ cursor: 'default' }}>
                <span className="viol__rule">{r.rule}</span>
                <span>{r.text}</span>
              </div>
            ))}
            {evalTarget.reasons
              .filter((r) => r.level === 'soft')
              .map((r, i) => (
                <div key={`s${i}`} className="viol viol--soft" style={{ cursor: 'default' }}>
                  <span className="viol__rule">{r.rule}</span>
                  <span>{r.text}</span>
                </div>
              ))}
          </div>
        </div>
        <div>
          <h3 style={{ marginBottom: 6 }}>Ringtausch-Vorschläge</h3>
          {result.note && <div className="callout small" style={{ marginBottom: 8 }}>{result.note}</div>}
          {result.suggestions.length === 0 && !result.note && <div className="muted small">Keine Vorschläge.</div>}
          <div className="stack" style={{ gap: 6 }}>
            {result.suggestions.map((sg, i) => (
              <div key={i} className="panel" style={{ padding: '8px 10px' }}>
                <div className="row row--between" style={{ gap: 10 }}>
                  <div className="grow">
                    <div className="row" style={{ gap: 6, marginBottom: 2 }}>
                      <span className="pill pill--accent">{sg.steps.length === 1 ? 'direkt' : `${sg.steps.length}er-Kette`}</span>
                      <span className={`pill ${sg.softCount ? 'pill--warn' : 'pill--ok'}`}>{sg.softCount ? `${sg.softCount} weiche Hinweise` : 'konfliktfrei'}</span>
                    </div>
                    <ol style={{ margin: '4px 0 0', paddingLeft: 18 }} className="small">
                      {sg.steps.map((st, j) => (
                        <li key={j}>
                          <b>{st.label}</b>
                          {st.from ? ` von ${fmtSlot(st.from.day, st.from.period)}` : ''} → {fmtSlot(st.to.day, st.to.period)}
                        </li>
                      ))}
                    </ol>
                  </div>
                  <button
                    className="btn btn--primary btn--sm"
                    onClick={() => {
                      setPlacements(applySwap(placements, sg));
                      toast(`Tausch angewendet (${sg.steps.length} Schritte) – mit Rückgängig widerrufbar.`, 'ok');
                      onClose();
                    }}
                  >
                    Anwenden
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
}
