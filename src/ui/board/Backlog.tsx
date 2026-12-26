import { useMemo } from 'react';
import type { PlanModel } from '../../domain/model';
import { unitLabel } from '../../domain/model';
import type { LessonUnit } from '../../domain/units';
import type { PlacementMap } from '../../domain/validate';
import { useBoardUi } from './boardStore';
import { classSort } from '../common';

interface Props {
  model: PlanModel;
  pmap: PlacementMap;
  selectedUnitId: string | null;
  draggingUnitId: string | null;
  onSelect: (id: string) => void;
  onDragStart: (id: string) => void;
  onDragEnd: () => void;
  onDropToBacklog: (id: string) => void;
}

export function Backlog({ model, pmap, selectedUnitId, draggingUnitId, onSelect, onDragStart, onDragEnd, onDropToBacklog }: Props) {
  const ui = useBoardUi();
  const classes = useMemo(() => [...model.data.classes].sort(classSort), [model]);

  const groups = useMemo(() => {
    const unplaced = model.units.filter((u) => !pmap.has(u.id));
    const filtered = unplaced.filter((u) => {
      if (ui.backlogClass && !(model.unitClasses.get(u.id) ?? []).includes(ui.backlogClass)) return false;
      if (ui.backlogTeacher && !(model.unitTeachers.get(u.id) ?? []).includes(ui.backlogTeacher)) return false;
      if (ui.backlogBand && u.bandId !== ui.backlogBand) return false;
      if (ui.backlogSearch) {
        const q = ui.backlogSearch.toLowerCase();
        const label = unitLabel(model, u).toLowerCase();
        const teachers = (model.unitTeachers.get(u.id) ?? []).map((t) => model.teacherById.get(t)?.name.toLowerCase() ?? '').join(' ');
        if (!label.includes(q) && !teachers.includes(q)) return false;
      }
      return true;
    });
    const byKey = new Map<string, { title: string; order: number; units: LessonUnit[] }>();
    for (const u of filtered) {
      let key: string;
      let title: string;
      let order: number;
      if (u.bandId) {
        key = `band:${u.bandId}`;
        title = `Schiene ${model.bandById.get(u.bandId)?.name ?? ''}`;
        order = 10000;
      } else {
        const g = model.groupById.get(u.groupIds[0]);
        const cls = g?.classId ? model.classById.get(g.classId) : undefined;
        if (cls) {
          key = `class:${cls.id}`;
          title = `Klasse ${cls.name}`;
          order = cls.grade * 100 + classes.findIndex((c) => c.id === cls.id);
        } else {
          key = 'courses';
          title = 'Kurse (klassenübergreifend)';
          order = 9000;
        }
      }
      const entry = byKey.get(key) ?? { title, order, units: [] };
      entry.units.push(u);
      byKey.set(key, entry);
    }
    return [...byKey.values()].sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
  }, [model, pmap, ui.backlogClass, ui.backlogTeacher, ui.backlogBand, ui.backlogSearch, classes]);

  const total = model.units.filter((u) => !pmap.has(u.id)).reduce((a, u) => a + u.length, 0);
  const shown = groups.reduce((a, g) => a + g.units.reduce((x, u) => x + u.length, 0), 0);

  return (
    <>
      <div className="aside__head">
        <div>
          <h3>Unverteilt</h3>
          <div className="tiny muted">
            {total === 0 ? 'Alles verteilt' : `${total} Stunden offen${shown !== total ? `, ${shown} angezeigt` : ''}`}
          </div>
        </div>
      </div>
      <div
        className="aside__body"
        onDragOver={(e) => {
          if (draggingUnitId && pmap.has(draggingUnitId)) e.preventDefault();
        }}
        onDrop={(e) => {
          const id = e.dataTransfer.getData('text/plain') || draggingUnitId;
          if (id && pmap.has(id)) {
            e.preventDefault();
            onDropToBacklog(id);
          }
        }}
      >
        <div className="backlog-filters">
          <select className="select select--sm" value={ui.backlogClass} onChange={(e) => ui.set({ backlogClass: e.target.value })} aria-label="Nach Klasse filtern">
            <option value="">Alle Klassen</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select className="select select--sm" value={ui.backlogTeacher} onChange={(e) => ui.set({ backlogTeacher: e.target.value })} aria-label="Nach Lehrkraft filtern">
            <option value="">Alle Lehrkräfte</option>
            {[...model.data.teachers].sort((a, b) => a.name.localeCompare(b.name)).map((t) => (
              <option key={t.id} value={t.id}>
                {t.short} · {t.name}
              </option>
            ))}
          </select>
          <select className="select select--sm" value={ui.backlogBand} onChange={(e) => ui.set({ backlogBand: e.target.value })} aria-label="Nach Schiene filtern">
            <option value="">Alle Schienen</option>
            {model.data.bands.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
          <input className="input input--sm" placeholder="Suchen…" value={ui.backlogSearch} onChange={(e) => ui.set({ backlogSearch: e.target.value })} aria-label="Backlog durchsuchen" />
        </div>
        {groups.length === 0 && (
          <div className={`callout small ${model.units.length === 0 ? '' : 'callout--ok'}`}>
            {model.units.length === 0
              ? 'Noch keine Lerngruppen. Sie entstehen aus Klassen und Stundentafel (Stammdaten → Stundentafel → „Klassenkurse anlegen“) oder unter Lerngruppen & Schienen.'
              : total === 0
                ? 'Alle Stunden sind im Plan. Platzierte Stunden können hierher zurückgezogen werden.'
                : 'Kein Treffer für diese Filter.'}
          </div>
        )}
        {groups.map((g) => (
          <div key={g.title} className="backlog-group">
            <div className="backlog-group__title">
              <span>{g.title}</span>
              <span className="num">{g.units.reduce((a, u) => a + u.length, 0)} h</span>
            </div>
            {g.units.map((u) => (
              <BacklogItem key={u.id} model={model} unit={u} selected={selectedUnitId === u.id} onSelect={onSelect} onDragStart={onDragStart} onDragEnd={onDragEnd} />
            ))}
          </div>
        ))}
      </div>
    </>
  );
}

function BacklogItem({ model, unit, selected, onSelect, onDragStart, onDragEnd }: { model: PlanModel; unit: LessonUnit; selected: boolean; onSelect: (id: string) => void; onDragStart: (id: string) => void; onDragEnd: () => void }) {
  const g = model.groupById.get(unit.groupIds[0]);
  const s = g ? model.subjectById.get(g.subjectId) : undefined;
  const teachers = (model.unitTeachers.get(unit.id) ?? []).map((t) => model.teacherById.get(t)?.short).filter(Boolean);
  const band = unit.bandId ? model.bandById.get(unit.bandId) : undefined;
  const text = band ? `${band.name} · ${unit.groupIds.length} Gruppen` : `${g?.name ?? unit.id} · ${teachers.join('/') || 'ohne Lehrkraft'}`;
  return (
    <div
      className={`backlog-item ${selected ? 'backlog-item--selected' : ''}`}
      style={{ '--subject': band ? 'var(--accent)' : (s?.color ?? '#888') } as React.CSSProperties}
      draggable
      title={text}
      onClick={() => onSelect(unit.id)}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', unit.id);
        onDragStart(unit.id);
      }}
      onDragEnd={onDragEnd}
    >
      <span className="backlog-item__code">{band ? '⫶' : (s?.short ?? '?')}</span>
      <span className="backlog-item__text">{text}</span>
      <span className="backlog-item__len">{unit.length === 2 ? '2 h' : '1 h'}</span>
    </div>
  );
}
