import { useCallback, useEffect, useMemo, useState } from 'react';
import { Undo2, Redo2, Printer, Info } from 'lucide-react';
import { useStore } from '../../store/store';
import { useModel, usePlacementMap, usePlacements, useReport } from '../hooks';
import { evaluateAllSlots, evaluateSlot, remainingUnitsByClass } from '../../domain/validate';
import type { SlotRef } from '../../domain/types';
import { fmtSlot, unitLabel } from '../../domain/model';
import { Grid } from './Grid';
import { buildCells, PERSPECTIVE_LABEL, type Perspective } from './cells';
import { Backlog } from './Backlog';
import { Inspector } from './Inspector';
import { SwapAssistant } from './SwapAssistant';
import { ValidationPanel } from './ValidationPanel';
import { useBoardUi } from './boardStore';
import { Segmented, classSort, useToast } from '../common';
import { canPrint } from '../export/ExportPage';

export function Board() {
  const model = useModel();
  const placements = usePlacements();
  const pmap = usePlacementMap();
  const report = useReport(model, placements);
  const placeUnit = useStore((s) => s.placeUnit);
  const unplaceUnit = useStore((s) => s.unplaceUnit);
  const undo = useStore((s) => s.undo);
  const redo = useStore((s) => s.redo);
  const canUndo = useStore((s) => s.past.length > 0);
  const canRedo = useStore((s) => s.future.length > 0);
  const scenario = useStore((s) => s.data.scenarios.find((sc) => sc.id === s.data.activeScenarioId));
  const ui = useBoardUi();
  const toast = useToast();

  const [draggingUnitId, setDragging] = useState<string | null>(null);
  const [hoverSlot, setHoverSlot] = useState<string | null>(null);
  const [pickMode, setPickMode] = useState(false);
  const [swap, setSwap] = useState<{ unitId: string; target: SlotRef } | null>(null);

  const classes = useMemo(() => [...model.data.classes].sort(classSort), [model]);
  const entities = useMemo(() => {
    switch (ui.perspective) {
      case 'class':
        return classes.map((c) => ({ id: c.id, label: c.name }));
      case 'teacher':
        return [...model.data.teachers].sort((a, b) => a.name.localeCompare(b.name)).map((t) => ({ id: t.id, label: `${t.short} · ${t.name}` }));
      case 'room':
        return [...model.data.rooms].sort((a, b) => a.name.localeCompare(b.name, 'de', { numeric: true })).map((r) => ({ id: r.id, label: r.name }));
      case 'student':
        return [...model.data.students]
          .sort((a, b) => a.lastName.localeCompare(b.lastName) || a.firstName.localeCompare(b.firstName))
          .map((s) => ({ id: s.id, label: `${s.lastName}, ${s.firstName} (${model.classById.get(s.classId)?.name ?? '?'})` }));
    }
  }, [ui.perspective, classes, model]);

  // Entität sicherstellen
  const setUi = ui.set;
  useEffect(() => {
    const fallback = entities[0]?.id ?? '';
    if (fallback !== ui.entityId && !entities.some((e) => e.id === ui.entityId)) setUi({ entityId: fallback });
  }, [entities, ui.entityId, setUi]);

  const hardUnits = useMemo(() => new Set(report.violations.filter((v) => v.level === 'hard').flatMap((v) => v.unitIds)), [report]);
  const cells = useMemo(() => buildCells(model, placements, ui.perspective, ui.entityId, hardUnits), [model, placements, ui.perspective, ui.entityId, hardUnits]);

  const remaining = useMemo(() => remainingUnitsByClass(model, pmap), [model, pmap]);
  const slotStatus = useMemo(() => {
    if (!draggingUnitId) return null;
    const unit = model.unitById.get(draggingUnitId);
    if (!unit) return null;
    return evaluateAllSlots(model, pmap, unit, { preferRooms: pmap.get(draggingUnitId)?.rooms, remainingByClass: remaining });
  }, [draggingUnitId, model, pmap, remaining]);

  const endDrag = useCallback(() => {
    setDragging(null);
    setHoverSlot(null);
  }, []);

  const tryPlace = useCallback(
    (unitId: string, day: number, period: number, alt: boolean) => {
      const unit = model.unitById.get(unitId);
      if (!unit) return;
      const existing = pmap.get(unitId);
      if (existing?.pinned) {
        toast('Diese Stunde ist fixiert. Erst die Fixierung lösen.', 'bad');
        return;
      }
      if (existing && existing.day === day && existing.period === period) return;
      const ev = evaluateSlot(model, pmap, unit, day, period, { preferRooms: existing?.rooms, remainingByClass: remaining });
      if (ev.level === 'hard' && !alt) {
        setSwap({ unitId, target: { day, period } });
        return;
      }
      placeUnit(unitId, day, period, ev.rooms, { forced: ev.level === 'hard' });
      ui.set({ selectedUnitId: unitId });
      if (ev.level === 'hard') toast(`Erzwungen: ${ev.reasons.filter((r) => r.level === 'hard').map((r) => r.text).join('; ')}`, 'bad');
      else if (ev.level === 'soft') toast(`Platziert mit Hinweis: ${ev.reasons.map((r) => r.text).join('; ')}`);
    },
    [model, pmap, placeUnit, remaining, toast, ui],
  );

  const onDrop = useCallback(
    (unitId: string, day: number, period: number, alt: boolean) => {
      endDrag();
      tryPlace(unitId, day, period, alt);
    },
    [endDrag, tryPlace],
  );

  const onPickSlot = useCallback(
    (day: number, period: number) => {
      setPickMode(false);
      if (ui.selectedUnitId) tryPlace(ui.selectedUnitId, day, period, false);
    },
    [ui.selectedUnitId, tryPlace],
  );

  // Tastatur: Entf = ins Backlog, Esc = Auswahl/Pick beenden
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (e.key === 'Escape') {
        setPickMode(false);
        ui.set({ selectedUnitId: null });
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && ui.selectedUnitId && pmap.has(ui.selectedUnitId) && !pmap.get(ui.selectedUnitId)?.pinned) {
        unplaceUnit(ui.selectedUnitId);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ui, pmap, unplaceUnit]);

  const hoverEval = hoverSlot && slotStatus ? slotStatus.get(hoverSlot) : null;
  const draggingUnit = draggingUnitId ? model.unitById.get(draggingUnitId) : null;

  return (
    <div className="board">
      <aside className="board__aside">
        <Backlog model={model} pmap={pmap} selectedUnitId={ui.selectedUnitId} draggingUnitId={draggingUnitId} onSelect={(id) => ui.set({ selectedUnitId: id })} onDragStart={setDragging} onDragEnd={endDrag} onDropToBacklog={(id) => { endDrag(); if (pmap.get(id)?.pinned) toast('Fixierte Stunden bleiben im Plan.', 'bad'); else unplaceUnit(id); }} />
      </aside>

      <section className="board__center">
        <div className="board__toolbar">
          <Segmented<Perspective>
            value={ui.perspective}
            onChange={(p) => ui.set({ perspective: p })}
            options={(['class', 'teacher', 'room', 'student'] as Perspective[]).map((p) => ({ value: p, label: PERSPECTIVE_LABEL[p] }))}
          />
          <select className="select" style={{ width: 'auto', minWidth: 160, maxWidth: 320 }} value={ui.entityId} onChange={(e) => ui.set({ entityId: e.target.value })} aria-label={PERSPECTIVE_LABEL[ui.perspective]}>
            {entities.map((e) => (
              <option key={e.id} value={e.id}>
                {e.label}
              </option>
            ))}
          </select>
          <span className="muted small nowrap" title="Aktiver Entwurf">
            <b>{scenario?.name}</b>
          </span>
          <div className="grow" />
          <button className="btn btn--icon" onClick={undo} disabled={!canUndo} title="Rückgängig (Strg/⌘+Z)" aria-label="Rückgängig">
            <Undo2 />
          </button>
          <button className="btn btn--icon" onClick={redo} disabled={!canRedo} title="Wiederholen (Strg/⌘+Shift+Z)" aria-label="Wiederholen">
            <Redo2 />
          </button>
          {canPrint() && (
            <button className="btn btn--icon" onClick={() => window.print()} title="Diese Ansicht drucken" aria-label="Drucken">
              <Printer />
            </button>
          )}
        </div>

        <div className={`statusbar ${hoverEval ? `statusbar--${hoverEval.level}` : ''}`}>
          {pickMode ? (
            <>
              <Info size={15} /> Zielslot im Raster anklicken – <span className="kbd">Esc</span> bricht ab.
            </>
          ) : draggingUnit ? (
            hoverEval && hoverSlot ? (
              <span>
                <b>{fmtSlot(Number(hoverSlot.split('-')[0]), Number(hoverSlot.split('-')[1]), draggingUnit.length)}</b>:{' '}
                {hoverEval.reasons.length ? hoverEval.reasons.map((r) => `${r.level === 'hard' ? '✖' : '▲'} ${r.text}`).join(' · ') : 'konfliktfrei platzierbar'}
              </span>
            ) : (
              <span>
                <b>{unitLabel(model, draggingUnit)}</b> ziehen – grün frei, gelb mit Hinweis, rot blockiert (⌥ Alt erzwingt).
              </span>
            )
          ) : (
            <span className="muted">
              {report.placed} von {model.units.length} Einheiten platziert · {report.hard ? <b style={{ color: 'var(--bad)' }}>{report.hard} harte Konflikte</b> : <b style={{ color: 'var(--ok)' }}>keine harten Konflikte</b>} · {report.soft} Strafpunkte
            </span>
          )}
        </div>

        <div className="board__gridwrap">
          {entities.length === 0 && ui.perspective === 'student' && model.data.classes.length > 0 ? (
            <div className="callout">Pläne für einzelne Schüler gibt es nur für Klassen mit Namensliste. Deine Klassen führen nur Zahlen. Wähle oben „Klasse“, dort siehst du alle Teilgruppen der Klasse.</div>
          ) : entities.length === 0 ? (
            <div className="callout">
              Für diese Perspektive gibt es noch keine Stammdaten. Lege unter <b>Stammdaten</b> Klassen, Lehrkräfte, Räume und die Stundentafel an – oder lade dort unter <b>Einstellungen</b> die Beispielschule bzw. eine Sicherung (JSON).
            </div>
          ) : (
            <Grid
              grid={model.data.grid}
              cells={cells}
              selectedUnitId={ui.selectedUnitId}
              slotStatus={slotStatus}
              hoverSlot={hoverSlot}
              draggingUnitId={draggingUnitId}
              pickMode={pickMode}
              readOnly={ui.perspective === 'student'}
              onSelect={(id) => ui.set({ selectedUnitId: id, rightTab: 'inspector' })}
              onDragStartUnit={setDragging}
              onDragEndUnit={endDrag}
              onHoverSlot={setHoverSlot}
              onDropUnit={onDrop}
              onPickSlot={onPickSlot}
            />
          )}
          <div className="print-only">
            <p className="tiny muted">
              {model.data.settings.schoolName} · {PERSPECTIVE_LABEL[ui.perspective]} {entities.find((e) => e.id === ui.entityId)?.label} · Entwurf {scenario?.name}
            </p>
          </div>
        </div>
      </section>

      <aside className="board__aside board__aside--right">
        <div className="aside__head">
          <Segmented<'inspector' | 'check'> value={ui.rightTab} onChange={(t) => ui.set({ rightTab: t })} options={[{ value: 'inspector', label: 'Details' }, { value: 'check', label: <>Prüfung <span className={`pill ${report.hard ? 'pill--bad' : 'pill--ok'}`}>{report.hard}</span></> }]} />
        </div>
        {ui.rightTab === 'check' ? (
          <ValidationPanel model={model} report={report} />
        ) : (
          <Inspector
            model={model}
            placements={placements}
            pmap={pmap}
            report={report}
            selectedUnitId={ui.selectedUnitId}
            onStartPick={() => setPickMode(true)}
            onPlaceDirect={(id, d, p) => tryPlace(id, d, p, false)}
            onForceOpen={(id, d, p) => setSwap({ unitId: id, target: { day: d, period: p } })}
          />
        )}
      </aside>

      {swap && <SwapAssistant model={model} placements={placements} pmap={pmap} unitId={swap.unitId} target={swap.target} onClose={() => setSwap(null)} />}
    </div>
  );
}
