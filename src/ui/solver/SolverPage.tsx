import { useEffect, useMemo, useRef, useState } from 'react';
import { Play, Square, Check, Copy } from 'lucide-react';
import { useStore } from '../../store/store';
import { useModel, usePlacements } from '../hooks';
import { SolverClient } from '../../solver/client';
import type { SolverProgress, SolverResult } from '../../solver/solver';
import { validatePlan, ruleName } from '../../domain/validate';
import { dataIssues } from '../../domain/checks';
import { Field, Stat, useToast } from '../common';
import { InputGuide, KindTag } from '../kinds';

export function SolverPage() {
  const model = useModel();
  const data = useStore((s) => s.data);
  const placements = usePlacements();
  const setPlacements = useStore((s) => s.setPlacements);
  const addScenario = useStore((s) => s.addScenario);
  const toast = useToast();
  const [seconds, setSeconds] = useState(20);
  const [mode, setMode] = useState<'keep' | 'rebuild'>('keep');
  const [keepConflicts, setKeepConflicts] = useState(false);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<SolverProgress | null>(null);
  const [history, setHistory] = useState<number[]>([]);
  const [result, setResult] = useState<SolverResult | null>(null);
  const client = useRef(new SolverClient());
  useEffect(() => () => client.current.stop(), []);

  const issues = useMemo(() => dataIssues(model).filter((i) => i.level === 'error'), [model]);
  const resultReport = useMemo(() => (result ? validatePlan(model, result.placements) : null), [result, model]);
  const currentReport = useMemo(() => validatePlan(model, placements), [model, placements]);
  const pinnedCount = placements.filter((p) => p.pinned).length;

  const start = async () => {
    setRunning(true);
    setResult(null);
    setHistory([]);
    setProgress(null);
    try {
      const res = await client.current.start(data, placements, { timeLimitMs: seconds * 1000, mode, keepConflicts, seed: Date.now() % 100000 }, (p) => {
        setProgress(p);
        if (p.phase === 'improve') setHistory((h) => (h.length > 300 ? [...h.slice(-299), p.soft] : [...h, p.soft]));
      });
      setResult(res);
      toast(`Solver fertig: ${res.stats.placed} Einheiten platziert, ${res.stats.hardClash + res.stats.hardGap} harte Verstöße.`, res.stats.hardClash + res.stats.hardGap === 0 ? 'ok' : 'info');
    } catch (e) {
      toast(`Solver-Fehler: ${e instanceof Error ? e.message : e}`, 'bad');
    } finally {
      setRunning(false);
    }
  };

  const pct = progress ? Math.min(100, Math.round((progress.elapsedMs / (seconds * 1000)) * 100)) : 0;

  return (
    <div className="stack stack--lg">
      <InputGuide
        items={{
          input: 'Nur die Rechenzeit und ob vorhandene Stunden bleiben sollen.',
          calc: 'Tag, Stunde und Raum für jeden Kurs. Übernimm das Ergebnis danach in den Entwurf, unter „Planung“ kannst du alles verschieben.',
        }}
      />
      {issues.length > 0 && (
        <div className="callout callout--warn small">
          <b>{issues.length} Stammdaten-Fehler</b> – der Solver läuft trotzdem, aber z. B. Gruppen ohne Lehrkraft oder ohne passenden Raum bleiben Konflikte. Details unter Planung → Prüfung.
        </div>
      )}
      <div className="hero-grid">
        <div className="panel">
          <div className="panel__head">
            <h3>Lauf konfigurieren</h3>
          </div>
          <div className="panel__body stack">
            <Field label="Rechenzeit (Sekunden)" hint="Konstruktion dauert unter einer Sekunde; danach verbessert die lokale Suche die weichen Kriterien. 20–60 s sind für eine Schule dieser Größe üblich.">
              <input type="range" min={3} max={180} value={seconds} onChange={(e) => setSeconds(Number(e.target.value))} aria-label="Rechenzeit" />
              <span className="num">{seconds} s</span>
            </Field>
            <Field label="Ausgangslage">
              <label className="row small" style={{ gap: 6 }}>
                <input type="radio" name="mode" checked={mode === 'keep'} onChange={() => setMode('keep')} /> Bestehende Platzierungen als Start, nur Backlog auffüllen und verbessern
              </label>
              <label className="row small" style={{ gap: 6 }}>
                <input type="radio" name="mode" checked={mode === 'rebuild'} onChange={() => setMode('rebuild')} /> Alles neu berechnen – nur fixierte Stunden ({pinnedCount}) bleiben
              </label>
            </Field>
            <label className="row small" style={{ gap: 6 }}>
              <input type="checkbox" checked={keepConflicts} onChange={(e) => setKeepConflicts(e.target.checked)} /> Rest-Konflikte im Plan lassen statt ins Backlog zu legen
            </label>
            <div className="row">
              {!running ? (
                <button className="btn btn--primary" onClick={start}>
                  <Play /> Solver starten
                </button>
              ) : (
                <button className="btn btn--danger" onClick={() => client.current.requestStop()}>
                  <Square /> Stoppen (beste Lösung behalten)
                </button>
              )}
              <span className="muted small">
                Aktueller Entwurf: {currentReport.placed}/{model.units.length} platziert, {currentReport.hard} harte Verstöße
              </span>
            </div>
          </div>
        </div>
        <div className="panel">
          <div className="panel__head">
            <h3>Fortschritt</h3>
            {progress && <span className="pill pill--accent">{progress.phase === 'done' ? 'fertig' : progress.phase === 'construct' || progress.phase === 'build' ? 'Konstruktion' : 'Verbesserung'}</span>}
          </div>
          <div className="panel__body stack">
            <div className="progress">
              <div style={{ width: `${running ? pct : progress ? 100 : 0}%` }} />
            </div>
            {progress ? (
              <>
                <div className="row" style={{ gap: 18 }}>
                  <Stat label="harte Verstöße" value={progress.hardClash + progress.hardGap} kind={progress.hardClash + progress.hardGap ? 'bad' : 'ok'} />
                  <Stat label="Strafpunkte (intern)" value={Math.round(progress.soft)} kind="warn" />
                  <Stat label="platziert" value={`${progress.placed}/${model.units.length}`} />
                  <Stat label="Iterationen" value={progress.iterations.toLocaleString('de-DE')} />
                  <Stat label="Sekunden" value={(progress.elapsedMs / 1000).toFixed(1)} />
                </div>
                <Sparkline values={history} />
                <div className="tiny muted">Beste gefundene Lösung: {progress.bestHard === Infinity ? '–' : `${progress.bestHard} hart / ${Math.round(progress.bestSoft)} Strafpunkte`}. Der interne Score zählt pro Schülerprofil; die Prüfung im Board fasst gleiche Verstöße je Klasse zusammen.</div>
              </>
            ) : (
              <p className="muted small">Der Solver läuft in einem Web Worker – die Oberfläche bleibt bedienbar. Konstruktionsheuristik (schwierigste Einheiten zuerst: Schienen, Doppelstunden, Lehrkräfte mit vielen Sperren), danach Late-Acceptance-Suche mit Verschiebe- und Tauschzügen.</p>
            )}
          </div>
        </div>
      </div>

      {result && resultReport && (
        <div className="panel">
          <div className="panel__head">
            <h3>Ergebnis <KindTag kind="calc" /></h3>
            <div className="row">
              <button className="btn" onClick={() => { const id = addScenario(`Solver ${new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}`, result.placements); toast('Als neues Szenario gespeichert und aktiviert.', 'ok'); void id; }}>
                <Copy /> Als neues Szenario
              </button>
              <button className="btn btn--primary" onClick={() => { setPlacements(result.placements); toast('In den aktiven Entwurf übernommen – mit Rückgängig widerrufbar.', 'ok'); }}>
                <Check /> In aktiven Entwurf übernehmen
              </button>
            </div>
          </div>
          <div className="panel__body stack">
            <div className="row" style={{ gap: 18 }}>
              <Stat label="platziert" value={`${resultReport.placed}/${model.units.length}`} />
              <Stat label="harte Verstöße" value={resultReport.hard} kind={resultReport.hard ? 'bad' : 'ok'} />
              <Stat label="Strafpunkte" value={resultReport.soft} kind="warn" />
              <Stat label="unverteilt" value={resultReport.unplaced} kind={resultReport.unplaced ? 'warn' : 'ok'} />
            </div>
            <div className="wrap">
              {Object.entries(resultReport.byRule)
                .sort()
                .map(([rule, n]) => (
                  <span key={rule} className={`pill ${rule.startsWith('HC') ? 'pill--bad' : 'pill--warn'}`}>
                    {rule} {ruleName(rule)}: {n}
                  </span>
                ))}
            </div>
            {resultReport.unplaced > 0 && <div className="callout callout--warn small">{resultReport.unplaced} Einheiten konnten nicht konfliktfrei platziert werden und liegen im Backlog. Typische Ursachen: Lehrkraft mit zu vielen Sperren, zu wenige Fachräume, Teilgruppen über die Raumkapazität.</div>}
          </div>
        </div>
      )}
    </div>
  );
}

function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) return <svg className="sparkline" viewBox="0 0 300 48" aria-hidden="true" />;
  const max = Math.max(...values);
  const min = Math.min(...values);
  const span = Math.max(1, max - min);
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * 300},${44 - ((v - min) / span) * 40 + 2}`).join(' ');
  return (
    <svg className="sparkline" viewBox="0 0 300 48" preserveAspectRatio="none" role="img" aria-label="Verlauf der Strafpunkte">
      <polyline points={pts} fill="none" stroke="var(--accent)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
      <text x="2" y="10" fontSize="9" fill="var(--fg-muted)">
        {Math.round(max)}
      </text>
      <text x="2" y="46" fontSize="9" fill="var(--fg-muted)">
        {Math.round(min)}
      </text>
    </svg>
  );
}
