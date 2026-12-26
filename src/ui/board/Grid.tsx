import { type DragEvent, memo } from 'react';
import { Lock, AlertTriangle, Flame } from 'lucide-react';
import type { TimeGrid } from '../../domain/types';
import { DAY_SHORT, DAY_NAMES, slotKey } from '../../domain/types';
import type { SlotEvaluation } from '../../domain/validate';
import type { CellEntry } from './cells';

export interface GridProps {
  grid: TimeGrid;
  cells: Map<string, CellEntry[]>;
  compact?: boolean;
  readOnly?: boolean;
  selectedUnitId?: string | null;
  highlightSlot?: string | null;
  slotStatus?: Map<string, SlotEvaluation> | null;
  hoverSlot?: string | null;
  draggingUnitId?: string | null;
  pickMode?: boolean;
  onSelect?: (unitId: string) => void;
  onDragStartUnit?: (unitId: string) => void;
  onDragEndUnit?: () => void;
  onHoverSlot?: (key: string | null) => void;
  onDropUnit?: (unitId: string, day: number, period: number, alt: boolean) => void;
  onPickSlot?: (day: number, period: number) => void;
}

export const Grid = memo(function Grid(props: GridProps) {
  const { grid, cells, compact, readOnly, selectedUnitId, highlightSlot, slotStatus, hoverSlot, draggingUnitId, pickMode } = props;
  const days = grid.days;
  const style = { '--days': days.length } as React.CSSProperties;

  const onDragOver = (e: DragEvent) => {
    if (readOnly || !draggingUnitId) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };

  return (
    <div className={`tt ${compact ? 'tt--compact' : ''}`} style={style} role="table" aria-label="Wochenraster">
      <div className="tt__corner" />
      {days.map((d) => (
        <div key={d} className="tt__head" role="columnheader" title={DAY_NAMES[d]}>
          {compact ? DAY_SHORT[d] : DAY_NAMES[d]}
        </div>
      ))}
      {grid.periods.map((p) => {
        const rows = [
          <div key={`t${p.index}`} className="tt__time" role="rowheader">
            <b>{p.index}</b>
            {!compact && (
              <span>
                {p.start}–{p.end}
              </span>
            )}
          </div>,
          ...days.map((d) => {
            const key = slotKey(d, p.index);
            const entries = cells.get(key) ?? [];
            const status = slotStatus?.get(key);
            const cls = ['tt__cell'];
            if (grid.afternoonFrom && p.index >= grid.afternoonFrom) cls.push('tt__cell--afternoon');
            if (status) cls.push(`tt__cell--${status.level === 'ok' ? 'ok' : status.level}`);
            if (hoverSlot === key) cls.push('tt__cell--hover');
            if (highlightSlot === key) cls.push('tt__cell--highlight');
            if (pickMode) cls.push('tt__cell--pick');
            const title = status ? status.reasons.map((r) => `${r.level === 'hard' ? '✖' : '▲'} ${r.text}`).join('\n') || 'Konfliktfrei platzierbar' : undefined;
            return (
              <div
                key={key}
                className={cls.join(' ')}
                role="cell"
                title={title}
                onDragOver={onDragOver}
                onDragEnter={(e) => {
                  if (!draggingUnitId) return;
                  e.preventDefault();
                  props.onHoverSlot?.(key);
                }}
                onDrop={(e) => {
                  if (readOnly) return;
                  e.preventDefault();
                  const id = e.dataTransfer.getData('text/plain') || draggingUnitId;
                  if (id) props.onDropUnit?.(id, d, p.index, e.altKey);
                }}
                onClick={() => pickMode && props.onPickSlot?.(d, p.index)}
              >
                {entries.map((entry, i) => (
                  <Lesson key={`${entry.unitId}-${i}`} entry={entry} compact={!!compact} readOnly={!!readOnly} selected={selectedUnitId === entry.unitId} ghost={draggingUnitId === entry.unitId} onSelect={props.onSelect} onDragStart={props.onDragStartUnit} onDragEnd={props.onDragEndUnit} />
                ))}
              </div>
            );
          }),
        ];
        const brk = grid.breaksAfter[p.index];
        if (brk) rows.push(<div key={`b${p.index}`} className="tt__break">{brk}</div>);
        return rows;
      })}
    </div>
  );
});

function Lesson({ entry, compact, readOnly, selected, ghost, onSelect, onDragStart, onDragEnd }: { entry: CellEntry; compact: boolean; readOnly: boolean; selected: boolean; ghost: boolean; onSelect?: (id: string) => void; onDragStart?: (id: string) => void; onDragEnd?: () => void }) {
  const draggable = !readOnly && !entry.pinned && !compact;
  const cls = ['lesson'];
  if (entry.part !== 'single') cls.push(`lesson--${entry.part}`);
  if (entry.band) cls.push('lesson--band');
  if (selected) cls.push('lesson--selected');
  if (ghost) cls.push('lesson--ghost');
  if (!draggable) cls.push('lesson--readonly');
  return (
    <div
      className={cls.join(' ')}
      style={{ '--subject': entry.color } as React.CSSProperties}
      title={entry.tooltip}
      draggable={draggable}
      onClick={(e) => {
        e.stopPropagation();
        onSelect?.(entry.unitId);
      }}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', entry.unitId);
        onDragStart?.(entry.unitId);
      }}
      onDragEnd={() => onDragEnd?.()}
    >
      {entry.rows ? (
        <>
          {entry.part !== 'end' && entry.band && (
            <div className="lesson__band">
              <span>Schiene {entry.band}</span>
            </div>
          )}
          <div className="lesson__rows">
            {entry.rows.map((r, i) => (
              <div key={i}>
                <b style={{ color: r.color }}>{r.code}</b>
                <span>{r.a}</span>
                <span className="muted">{r.b}</span>
              </div>
            ))}
          </div>
        </>
      ) : (
        <>
          <div className="lesson__main">
            <b>{entry.code}</b>
            <span>{entry.title}</span>
          </div>
          {entry.part !== 'end' && (
            <div className="lesson__sub">
              <span>{entry.detail}</span>
            </div>
          )}
        </>
      )}
      {(entry.pinned || entry.forced || entry.hard) && (
        <div className="lesson__flags">
          {entry.pinned && <Lock className="pinned" />}
          {entry.forced && <Flame className="forced" />}
          {entry.hard && !entry.forced && <AlertTriangle className="hard" />}
        </div>
      )}
    </div>
  );
}
