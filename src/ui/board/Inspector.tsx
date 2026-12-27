import { useMemo } from 'react';
import { Lock, Unlock, Trash2, MoveRight, Flame } from 'lucide-react';
import type { PlanModel } from '../../domain/model';
import { fmtSlot, unitLabel } from '../../domain/model';
import { slotKey, type ID, type Placement } from '../../domain/types';
import { buildOccupancy, evaluateAllSlots, evaluateSlot, remainingUnitsByClass, roomBlocked, type PlacementMap, type PlanReport } from '../../domain/validate';
import { useStore } from '../../store/store';
import { Grid } from './Grid';
import { buildCells } from './cells';
import { useBoardUi } from './boardStore';
import { Pill } from '../common';

interface Props {
  model: PlanModel;
  placements: Placement[];
  pmap: PlacementMap;
  report: PlanReport;
  selectedUnitId: string | null;
  onStartPick: () => void;
  onPlaceDirect: (unitId: string, day: number, period: number) => void;
  onForceOpen: (unitId: string, day: number, period: number) => void;
}

export function Inspector({ model, placements, pmap, report, selectedUnitId, onStartPick, onPlaceDirect, onForceOpen }: Props) {
  const unit = selectedUnitId ? model.unitById.get(selectedUnitId) : undefined;
  const pl = selectedUnitId ? pmap.get(selectedUnitId) : undefined;
  const togglePin = useStore((s) => s.togglePin);
  const unplace = useStore((s) => s.unplaceUnit);
  const setRoom = useStore((s) => s.setRoom);
  const ui = useBoardUi();

  const occ = useMemo(() => (unit ? buildOccupancy(model, pmap, unit.id) : null), [model, pmap, unit]);

  const bestSlots = useMemo(() => {
    if (!unit || pl) return [];
    const all = evaluateAllSlots(model, pmap, unit, { remainingByClass: remainingUnitsByClass(model, pmap) });
    return [...all.entries()]
      .filter(([, ev]) => ev.level !== 'hard')
      .sort((a, b) => a[1].reasons.length - b[1].reasons.length)
      .slice(0, 6)
      .map(([key, ev]) => ({ key, ev }));
  }, [model, pmap, unit, pl]);

  const violations = useMemo(() => (unit ? report.violations.filter((v) => v.unitIds.includes(unit.id)) : []), [report, unit]);

  if (!unit) {
    return (
      <div className="aside__body">
        <div className="callout small">
          Stunde im Raster oder im Backlog anklicken, um Details zu sehen. Ziehen per Drag & Drop; Slots färben sich grün (frei), gelb (weiche Regel verletzt) oder rot (harter Konflikt). Mit gehaltener <span className="kbd">⌥ Alt</span>-Taste lässt sich ein roter Slot erzwingen.
        </div>
        <div className="aside__section">
          <div className="aside__title">Dieser Entwurf</div>
          <div className="row" style={{ gap: 16 }}>
            <span>
              <b className="num">{report.placed}</b> <span className="muted">platziert</span>
            </span>
            <span>
              <b className="num">{report.unplaced}</b> <span className="muted">offen</span>
            </span>
            <span className={report.hard ? 'pill pill--bad' : 'pill pill--ok'}>{report.hard} harte Konflikte</span>
            <span className="pill pill--warn">{report.soft} Strafpunkte</span>
          </div>
        </div>
      </div>
    );
  }

  const slotEval = pl ? evaluateSlot(model, pmap, unit, pl.day, pl.period, { preferRooms: pl.rooms }) : null;
  const firstTeacher = (model.unitTeachers.get(unit.id) ?? [])[0];
  const firstRoom = pl ? Object.values(pl.rooms).find((r) => !!r) : undefined;
  const highlight = pl ? slotKey(pl.day, pl.period) : null;

  return (
    <div className="aside__body">
      <div className="stack" style={{ gap: 4 }}>
        <div className="row row--between">
          <h3>{unitLabel(model, unit)}</h3>
          <span className="pill">{unit.length === 2 ? 'Doppelstunde' : 'Einzelstunde'}</span>
        </div>
        {pl ? (
          <div className="row" style={{ gap: 6 }}>
            <span className="muted">{fmtSlot(pl.day, pl.period, unit.length)}</span>
            {pl.pinned && <Pill kind="warn">fixiert</Pill>}
            {pl.forced && (
              <Pill kind="bad">
                <Flame size={12} /> erzwungen
              </Pill>
            )}
          </div>
        ) : (
          <span className="muted">Noch nicht im Plan</span>
        )}
      </div>

      {pl && (
        <div className="row" style={{ gap: 6 }}>
          <button className="btn btn--sm" onClick={() => togglePin(unit.id)} title={pl.pinned ? 'Fixierung lösen' : 'Fixieren – Solver und Tausch lassen die Stunde dann in Ruhe'}>
            {pl.pinned ? <Unlock /> : <Lock />} {pl.pinned ? 'Lösen' : 'Fixieren'}
          </button>
          <button className="btn btn--sm" onClick={onStartPick} disabled={pl.pinned} title="Zielslot im Raster anklicken; bei Konflikt schlägt der Assistent Tauschketten vor">
            <MoveRight /> Verschieben nach…
          </button>
          <button className="btn btn--sm btn--danger" onClick={() => unplace(unit.id)} disabled={pl.pinned}>
            <Trash2 /> Ins Backlog
          </button>
        </div>
      )}

      <div className="aside__section">
        <div className="aside__title">{unit.groupIds.length > 1 ? 'Gruppen in dieser Schiene' : 'Lerngruppe'}</div>
        <div className="stack" style={{ gap: 6 }}>
          {unit.groupIds.map((gid) => {
            const g = model.groupById.get(gid);
            const s = g ? model.subjectById.get(g.subjectId) : undefined;
            const roomId = pl?.rooms[gid] ?? '';
            const type = s?.roomType ?? 'standard';
            const size = model.groupSize.get(gid) ?? 0;
            const roomOptions = model.data.rooms.filter((r) => r.type === type);
            return (
              <div key={gid} className="panel panel--soft" style={{ padding: '6px 8px' }}>
                <div className="row row--between">
                  <span>
                    <span className="swatch" style={{ background: s?.color }} /> <b>{g?.name}</b>
                  </span>
                  <span className="tiny muted">{size ? `${size} Schüler` : 'ohne Schülerliste'}</span>
                </div>
                <div className="tiny muted">
                  {s?.name} · {(g?.teacherIds ?? []).map((t) => model.teacherById.get(t)?.name).filter(Boolean).join(', ') || 'keine Lehrkraft'}
                </div>
                {pl && occ && (
                  <select
                    className="select select--sm"
                    style={{ marginTop: 4 }}
                    value={roomId}
                    onChange={(e) => setRoom(unit.id, gid, e.target.value)}
                    aria-label={`Raum für ${g?.name}`}
                  >
                    <option value="">— kein Raum —</option>
                    {roomOptions.map((r) => {
                      let used = 0;
                      for (let i = 0; i < unit.length; i++) used = Math.max(used, occ.roomSlots.get(r.id)?.get(slotKey(pl.day, pl.period + i)) ?? 0);
                      const free = used < r.parallelCapacity;
                      const blocked = roomBlocked(r, Array.from({ length: unit.length }, (_, i) => slotKey(pl.day, pl.period + i)));
                      const tooSmall = size > 0 && r.capacity < size;
                      return (
                        <option key={r.id} value={r.id}>
                          {r.name} ({r.capacity}) {blocked ? '· gesperrt' : free ? '' : '· belegt'} {tooSmall ? '· zu klein' : ''}
                        </option>
                      );
                    })}
                  </select>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {!pl && bestSlots.length > 0 && (
        <div className="aside__section">
          <div className="aside__title">Passende Slots</div>
          <div className="stack" style={{ gap: 4 }}>
            {bestSlots.map(({ key, ev }) => {
              const [d, p] = key.split('-').map(Number);
              return (
                <div key={key} className="row row--between" style={{ gap: 6 }}>
                  <span>
                    <span className={`dot`} style={{ background: ev.level === 'ok' ? 'var(--ok)' : 'var(--warn)', marginRight: 6 }} />
                    {fmtSlot(d, p, unit.length)}
                    {ev.reasons.length > 0 && <span className="tiny muted"> · {ev.reasons.length} Hinweis{ev.reasons.length > 1 ? 'e' : ''}</span>}
                  </span>
                  <button className="btn btn--sm" onClick={() => onPlaceDirect(unit.id, d, p)} title={ev.reasons.map((r) => r.text).join('\n')}>
                    Setzen
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
      {!pl && bestSlots.length === 0 && (
        <div className="callout callout--bad small">
          Kein konfliktfreier Slot für diese Einheit. Backlog-Element auf einen roten Slot ziehen, um Tauschketten vorzuschlagen, oder mit <span className="kbd">⌥ Alt</span> erzwingen.
          <div style={{ marginTop: 6 }}>
            <button className="btn btn--sm" onClick={() => onForceOpen(unit.id, model.days[0], 1)}>
              Tausch-Assistent öffnen
            </button>
          </div>
        </div>
      )}

      {slotEval && slotEval.reasons.length > 0 && (
        <div className="aside__section">
          <div className="aside__title">Hinweise zu dieser Platzierung</div>
          <div className="stack" style={{ gap: 2 }}>
            {slotEval.reasons.map((r, i) => (
              <div key={i} className={`viol viol--${r.level}`} style={{ cursor: 'default' }}>
                <span className="viol__rule">{r.rule}</span>
                <span>{r.text}</span>
              </div>
            ))}
          </div>
        </div>
      )}
      {violations.length > 0 && !slotEval?.reasons.length && (
        <div className="aside__section">
          <div className="aside__title">Regelverstöße mit dieser Stunde</div>
          {violations.map((v, i) => (
            <div key={i} className={`viol viol--${v.level}`} style={{ cursor: 'default' }}>
              <span className="viol__rule">{v.rule}</span>
              <span>{v.text}</span>
            </div>
          ))}
        </div>
      )}

      {firstTeacher && (
        <LinkedView title={`Plan ${model.teacherById.get(firstTeacher)?.name ?? ''}`} model={model} placements={placements} perspective="teacher" entityId={firstTeacher} highlight={highlight} selected={unit.id} onOpen={() => ui.set({ perspective: 'teacher', entityId: firstTeacher })} onSelect={(id) => ui.set({ selectedUnitId: id })} />
      )}
      {firstRoom && (
        <LinkedView title={`Raum ${model.roomById.get(firstRoom)?.name ?? ''}`} model={model} placements={placements} perspective="room" entityId={firstRoom} highlight={highlight} selected={unit.id} onOpen={() => ui.set({ perspective: 'room', entityId: firstRoom })} onSelect={(id) => ui.set({ selectedUnitId: id })} />
      )}
    </div>
  );
}

function LinkedView({ title, model, placements, perspective, entityId, highlight, selected, onOpen, onSelect }: { title: string; model: PlanModel; placements: Placement[]; perspective: 'teacher' | 'room'; entityId: ID; highlight: string | null; selected: string; onOpen: () => void; onSelect: (id: string) => void }) {
  const cells = useMemo(() => buildCells(model, placements, perspective, entityId), [model, placements, perspective, entityId]);
  return (
    <div className="aside__section">
      <div className="row row--between" style={{ marginBottom: 6 }}>
        <div className="aside__title" style={{ margin: 0 }}>
          {title}
        </div>
        <button className="btn btn--ghost btn--sm" onClick={onOpen}>
          Öffnen
        </button>
      </div>
      <Grid grid={model.data.grid} cells={cells} compact readOnly highlightSlot={highlight} selectedUnitId={selected} onSelect={onSelect} />
    </div>
  );
}
