import { useMemo, useState } from 'react';
import { Download, Upload, Printer, CalendarDays } from 'lucide-react';
import { useStore, uid } from '../../store/store';
import { useModel, usePlacements } from '../hooks';
import { buildGpu001, buildIcs, buildScheduleCsv, studentsToCsv, teachersFromCsv, teachersToCsv } from '../../domain/exports';
import { PERSPECTIVE_LABEL, type Perspective } from '../../domain/perspective';
import { Field, classSort, downloadText, isEmbedded, readFileText, useToast } from '../common';
import { PrintView, type PrintJob } from './PrintView';

export const canPrint = () => !isEmbedded();

export function ExportPage() {
  const model = useModel();
  const data = useStore((s) => s.data);
  const patch = useStore((s) => s.patch);
  const placements = usePlacements();
  const toast = useToast();
  const [icsKind, setIcsKind] = useState<Perspective>('teacher');
  const [icsId, setIcsId] = useState('');
  const [printKind, setPrintKind] = useState<'class' | 'teacher' | 'room'>('class');
  const [printId, setPrintId] = useState('');
  const [job, setJob] = useState<PrintJob | null>(null);
  const scenario = data.scenarios.find((s) => s.id === data.activeScenarioId);

  const entities = useMemo(() => {
    const classes = [...data.classes].sort(classSort).map((c) => ({ id: c.id, label: c.name }));
    const teachers = [...data.teachers].sort((a, b) => a.name.localeCompare(b.name)).map((t) => ({ id: t.id, label: `${t.short} · ${t.name}` }));
    const rooms = [...data.rooms].sort((a, b) => a.name.localeCompare(b.name, 'de', { numeric: true })).map((r) => ({ id: r.id, label: r.name }));
    const students = [...data.students].sort((a, b) => a.lastName.localeCompare(b.lastName)).map((s) => ({ id: s.id, label: `${s.lastName}, ${s.firstName} (${model.classById.get(s.classId)?.name})` }));
    return { class: classes, teacher: teachers, room: rooms, student: students };
  }, [data, model]);

  const icsList = entities[icsKind];
  const icsSel = icsList.find((e) => e.id === icsId) ?? icsList[0];
  const printList = entities[printKind];

  const importTeachers = async () => {
    const f = await readFileText('.csv,.txt,text/csv');
    if (!f) return;
    const res = teachersFromCsv(data, f.text, uid);
    if (!res.teachers.length) return toast(res.errors.join(' ') || 'Keine Lehrkräfte gefunden.', 'bad');
    patch({ teachers: [...data.teachers, ...res.teachers] });
    toast(`${res.teachers.length} Lehrkräfte importiert.`, 'ok');
  };

  if (job) return <PrintView job={job} onClose={() => setJob(null)} />;

  return (
    <div className="page">
      <div className="page__head">
        <div>
          <h1>Export, Kalender & Druck</h1>
          <p>Listen als CSV, Kalender-Feeds je Lehrkraft, Klasse oder Schüler, druckfertige Pläne und ein Untis-kompatibler Unterrichtsexport. Alle Exporte beziehen sich auf den aktiven Entwurf „{scenario?.name}“.</p>
        </div>
      </div>
      <div className="hero-grid">
        <div className="panel">
          <div className="panel__head">
            <h3>Listen (CSV / Excel)</h3>
          </div>
          <div className="panel__body stack">
            <div className="row">
              <button className="btn" onClick={() => downloadText('schueler.csv', studentsToCsv(data), 'text/csv')}>
                <Download /> Schülerliste
              </button>
              <button className="btn" onClick={() => downloadText('lehrkraefte.csv', teachersToCsv(data), 'text/csv')}>
                <Download /> Lehrkräfte
              </button>
              <button className="btn" onClick={importTeachers}>
                <Upload /> Lehrkräfte importieren
              </button>
            </div>
            <p className="tiny muted">Semikolon-getrennt mit UTF-8-BOM – Excel öffnet die Dateien direkt. Lehrkräfte-Import: Spalten Kürzel;Name;Deputat;Fächer (Fachkürzel, Komma-getrennt). Schüler-Import unter Stammdaten → Schüler.</p>
          </div>
        </div>
        <div className="panel">
          <div className="panel__head">
            <h3>Stundenplan-Daten</h3>
          </div>
          <div className="panel__body stack">
            <div className="row">
              <button className="btn" onClick={() => downloadText('stundenplan.csv', buildScheduleCsv(model, placements), 'text/csv')}>
                <Download /> Plan als CSV
              </button>
              <button className="btn" onClick={() => downloadText('GPU001.TXT', buildGpu001(model), 'text/plain')}>
                <Download /> Unterricht (GPU001)
              </button>
              <button className="btn" onClick={() => downloadText(`stundenplan-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data, null, 1), 'application/json')}>
                <Download /> Komplett-Sicherung (JSON)
              </button>
            </div>
            <p className="tiny muted">GPU001 folgt dem Spaltenlayout der Untis-Unterrichtsdatei (U-Nr, Wochenstunden, Klasse, Lehrer, Fach, Fachraum, Stammraum …); nicht abgebildete Felder bleiben leer.</p>
          </div>
        </div>
        <div className="panel">
          <div className="panel__head">
            <h3>
              <CalendarDays size={16} style={{ verticalAlign: '-3px' }} /> Kalender (iCal)
            </h3>
          </div>
          <div className="panel__body stack">
            <div className="form-grid">
              <Field label="Für">
                <select className="select" value={icsKind} onChange={(e) => { setIcsKind(e.target.value as Perspective); setIcsId(''); }}>
                  {(['teacher', 'class', 'student', 'room'] as Perspective[]).map((p) => (
                    <option key={p} value={p}>
                      {PERSPECTIVE_LABEL[p]}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={PERSPECTIVE_LABEL[icsKind]}>
                <select className="select" value={icsSel?.id ?? ''} onChange={(e) => setIcsId(e.target.value)}>
                  {icsList.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.label}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <div>
              <button className="btn btn--primary" disabled={!icsSel} onClick={() => icsSel && downloadText(`${icsSel.label.replace(/[^\wäöüÄÖÜß-]+/g, '_')}.ics`, buildIcs(model, placements, icsKind, icsSel.id, `Stundenplan ${icsSel.label}`), 'text/calendar')}>
                <Download /> .ics herunterladen
              </button>
            </div>
            <p className="tiny muted">Wöchentlich wiederkehrende Termine vom {new Date(data.settings.yearStart).toLocaleDateString('de-DE')} bis {new Date(data.settings.yearEnd).toLocaleDateString('de-DE')} (Einstellungen). Für WebCal-Abos die Datei auf einem Webserver ablegen.</p>
          </div>
        </div>
        <div className="panel">
          <div className="panel__head">
            <h3>
              <Printer size={16} style={{ verticalAlign: '-3px' }} /> Druck (PDF über den Browser)
            </h3>
          </div>
          <div className="panel__body stack">
            {!canPrint() && <div className="callout callout--warn small">In dieser eingebetteten Ansicht ist Drucken nicht möglich. Die lokal installierte App (npm run dev oder die HTML-Datei) druckt über den Browser-Dialog.</div>}
            <div className="form-grid">
              <Field label="Plantyp">
                <select className="select" value={printKind} onChange={(e) => { setPrintKind(e.target.value as typeof printKind); setPrintId(''); }}>
                  <option value="class">Klassenpläne</option>
                  <option value="teacher">Lehrerpläne</option>
                  <option value="room">Raumpläne (Türschild)</option>
                </select>
              </Field>
              <Field label="Auswahl">
                <select className="select" value={printId} onChange={(e) => setPrintId(e.target.value)}>
                  <option value="">Alle ({printList.length})</option>
                  {printList.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.label}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <div>
              <button className="btn btn--primary" onClick={() => setJob({ kind: printKind, ids: printId ? [printId] : printList.map((e) => e.id) })}>
                <Printer /> Druckansicht öffnen
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
