import { useEffect, useMemo } from 'react';
import { ArrowLeft, Printer } from 'lucide-react';
import { useStore } from '../../store/store';
import { useModel, usePlacements } from '../hooks';
import { buildCells } from '../board/cells';
import { Grid } from '../board/Grid';

export interface PrintJob {
  kind: 'class' | 'teacher' | 'room';
  ids: string[];
}

export function PrintView({ job, onClose }: { job: PrintJob; onClose: () => void }) {
  const model = useModel();
  const placements = usePlacements();
  const data = useStore((s) => s.data);
  const scenario = data.scenarios.find((s) => s.id === data.activeScenarioId);
  const sheets = useMemo(
    () =>
      job.ids.map((id) => {
        const label = job.kind === 'class' ? `Klasse ${model.classById.get(id)?.name ?? ''}` : job.kind === 'teacher' ? (model.teacherById.get(id)?.name ?? '') : `Raum ${model.roomById.get(id)?.name ?? ''}`;
        const sub = job.kind === 'class' ? `Klassenlehrkraft ${model.teacherById.get(model.classById.get(id)?.teacherId ?? '')?.name ?? '–'} · Stammraum ${model.roomById.get(model.classById.get(id)?.roomId ?? '')?.name ?? '–'}` : job.kind === 'teacher' ? `Kürzel ${model.teacherById.get(id)?.short} · Deputat ${model.teacherById.get(id)?.deputat} h` : `${model.roomById.get(id)?.building ?? ''} · ${model.roomById.get(id)?.capacity} Plätze`;
        return { id, label, sub, cells: buildCells(model, placements, job.kind, id) };
      }),
    [job, model, placements],
  );
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="page">
      <div className="row row--between no-print">
        <button className="btn" onClick={onClose}>
          <ArrowLeft /> Zurück
        </button>
        <span className="muted small">{sheets.length} Seite{sheets.length !== 1 ? 'n' : ''} · Im Druckdialog „Als PDF speichern“ wählen; Querformat empfohlen.</span>
        <button className="btn btn--primary" onClick={() => window.print()}>
          <Printer /> Drucken
        </button>
      </div>
      {sheets.map((s) => (
        <div key={s.id} className="print-sheet stack">
          <div className="row row--between">
            <div>
              <h2>{s.label}</h2>
              <div className="small muted">{s.sub}</div>
            </div>
            <div className="small muted" style={{ textAlign: 'right' }}>
              {data.settings.schoolName}
              <br />
              {scenario?.name} · Stand {new Date().toLocaleDateString('de-DE')}
            </div>
          </div>
          <Grid grid={data.grid} cells={s.cells} readOnly />
        </div>
      ))}
    </div>
  );
}
