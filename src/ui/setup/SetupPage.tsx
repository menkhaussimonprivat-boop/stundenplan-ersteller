import { useMemo, useState } from 'react';
import { ArrowRight, Check, Circle, CircleDashed, Minus, RotateCcw } from 'lucide-react';
import { useStore } from '../../store/store';
import { emptySchool } from '../../domain/types';
import { DEMO_SCHOOL_NAME, setupSteps, type SetupStep, type StepPhase, type StepTarget } from '../../domain/setup';
import { useModel, usePlacements } from '../hooks';
import { ConfirmDialog, Pill, TextInput, useToast } from '../common';
import { KindTag, type Kind } from '../kinds';

const PHASES: { id: StepPhase; kind: Kind; title: string; text: string }[] = [
  { id: 'input', kind: 'input', title: '1. Eintragen', text: 'Diese Angaben kennt nur deine Schule. Am besten von oben nach unten.' },
  { id: 'generate', kind: 'auto', title: '2. Anlegen lassen und prüfen', text: 'Die App macht Vorschläge aus deinen Angaben. Du kannst alles ändern.' },
  { id: 'calc', kind: 'calc', title: '3. Berechnen lassen', text: 'Hier musst du nichts mehr eintragen.' },
];
const ICON: Record<SetupStep['state'], React.ReactNode> = { done: <Check />, partial: <CircleDashed />, open: <Circle />, optional: <Minus /> };
const PILL: Record<SetupStep['state'], 'ok' | 'warn' | 'accent' | undefined> = { done: 'ok', partial: 'warn', open: 'accent', optional: undefined };

export function SetupPage({ onOpen }: { onOpen: (t: StepTarget) => void }) {
  const model = useModel();
  const placements = usePlacements();
  const settings = useStore((s) => s.data.settings);
  const patch = useStore((s) => s.patch);
  const replaceData = useStore((s) => s.replaceData);
  const toast = useToast();
  const [confirm, setConfirm] = useState(false);
  const steps = useMemo(() => setupSteps(model, placements.filter((p) => model.unitById.has(p.unitId)).length), [model, placements]);
  const isDemo = settings.schoolName === DEMO_SCHOOL_NAME;
  const next = steps.find((s) => s.state === 'open' || s.state === 'partial');

  return (
    <div className="page">
      <div className="page__head">
        <div>
          <h1>Einrichtung</h1>
          <p>Was du für einen Stundenplan eintragen musst, was die App daraus macht und wie weit du bist.</p>
        </div>
      </div>

      {isDemo ? (
        <div className="callout callout--accent row row--between">
          <span style={{ maxWidth: '70ch' }}>
            <b>Du siehst gerade die Beispielschule.</b> Alle Namen, Zahlen und der Plan sind erfunden und schon ausgefüllt. Für deine eigene Schule startest du mit leeren Feldern.
          </span>
          <button className="btn btn--primary" onClick={() => setConfirm(true)}>
            <RotateCcw /> Mit eigener Schule beginnen
          </button>
        </div>
      ) : (
        <div className="row">
          <label htmlFor="schulname">Name der Schule</label>
          <TextInput id="schulname" className="input input--inline" value={settings.schoolName} onCommit={(v) => patch({ settings: { ...settings, schoolName: v } })} />
        </div>
      )}

      {PHASES.map((ph) => (
        <section key={ph.id} className="panel">
          <div className="panel__head">
            <div>
              <h2>{ph.title}</h2>
              <p className="muted small">{ph.text}</p>
            </div>
            <KindTag kind={ph.kind} />
          </div>
          <ol className="steps">
            {steps
              .filter((s) => s.phase === ph.id)
              .map((s) => (
                <li key={s.id} className={`step step--${s.state}`}>
                  <span className="step__icon" aria-hidden="true">{ICON[s.state]}</span>
                  <div className="step__text">
                    <h3>{s.title}</h3>
                    <p>{s.input}</p>
                    <p className="muted small">{s.phase === 'input' ? 'Die App berechnet daraus:' : 'Ergebnis:'} {s.output}</p>
                  </div>
                  <Pill kind={PILL[s.state]}>{s.status}</Pill>
                  <button className={`btn ${!isDemo && next?.id === s.id ? 'btn--primary' : ''}`} onClick={() => onOpen(s.target)} aria-label={`${s.title} öffnen`}>
                    Öffnen <ArrowRight />
                  </button>
                </li>
              ))}
          </ol>
        </section>
      ))}

      {confirm && (
        <ConfirmDialog
          title="Mit eigener Schule beginnen?"
          text="Die Beispielschule mit ihrem Plan wird aus diesem Browser entfernt. Du kannst sie unter Stammdaten → Einstellungen jederzeit wieder laden. Hast du in der Beispielschule schon Eigenes eingetragen, lege dort vorher eine Sicherung (JSON) an."
          confirmLabel="Leer beginnen"
          onCancel={() => setConfirm(false)}
          onConfirm={() => {
            replaceData(emptySchool());
            setConfirm(false);
            toast('Leere Schule angelegt. Beginne mit dem Zeitraster.', 'ok');
          }}
        />
      )}
    </div>
  );
}
