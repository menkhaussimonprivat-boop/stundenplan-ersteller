import { useState } from 'react';
import { Download, Upload, RotateCcw, Sparkles } from 'lucide-react';
import { useStore, demoSchoolWithPlan, migrate } from '../../store/store';
import { emptySchool, type SchoolSettings, type SoftWeights } from '../../domain/types';
import { ConfirmDialog, Field, NumberInput, TextInput, downloadText, readFileText, useToast } from '../common';

const WEIGHT_LABELS: Record<keyof SoftWeights, string> = {
  teacherGap: 'SC-01 Springstunde Lehrkraft',
  sameSubjectDay: 'SC-02 Fach mehrfach am Tag',
  dailyLoad: 'SC-03 Tageshöchstlast (je Stunde darüber)',
  coreAfternoon: 'SC-04 Hauptfach nach der Kernzeit',
  partTimeFreeDay: 'SC-05 Teilzeit ohne freien Tag',
  teacherPreference: 'Wunschfrei nicht eingehalten',
  upperGradeGap: 'Hohlstunde Oberstufe',
  doubleOverLunch: 'Doppelstunde über Mittagspause',
};

export function SettingsPage() {
  const data = useStore((s) => s.data);
  const patch = useStore((s) => s.patch);
  const replaceData = useStore((s) => s.replaceData);
  const toast = useToast();
  const [confirm, setConfirm] = useState<'demo' | 'reset' | null>(null);
  const s = data.settings;
  const set = (p: Partial<SchoolSettings>) => patch({ settings: { ...s, ...p } });
  const setW = (k: keyof SoftWeights, v: number) => set({ weights: { ...s.weights, [k]: v } });

  const importJson = async () => {
    const f = await readFileText('.json,application/json');
    if (!f) return;
    try {
      const parsed = JSON.parse(f.text);
      if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.classes)) throw new Error('kein Stundenplan-Export');
      replaceData(migrate(parsed));
      toast(`„${f.name}“ geladen.`, 'ok');
    } catch (e) {
      toast(`Datei konnte nicht gelesen werden: ${e instanceof Error ? e.message : e}`, 'bad');
    }
  };

  return (
    <div className="stack stack--lg">
      <div className="panel">
        <div className="panel__head">
          <h3>Schule</h3>
        </div>
        <div className="panel__body form-grid">
          <Field label="Name der Schule">
            <TextInput value={s.schoolName} onCommit={(v) => set({ schoolName: v })} />
          </Field>
          <Field label="Vollzeit-Deputat (h/Woche)">
            <NumberInput value={s.fullTimeDeputat} min={1} max={40} onCommit={(v) => set({ fullTimeDeputat: v })} />
          </Field>
          <Field label="Teilzeit-Schwelle für SC-05" hint="Anteil am Vollzeit-Deputat, z. B. 0,6">
            <NumberInput value={s.partTimeThreshold} min={0} max={1} step={0.05} onCommit={(v) => set({ partTimeThreshold: v })} />
          </Field>
          <Field label="Erster Schultag (iCal)">
            <TextInput type="date" value={s.yearStart} onCommit={(v) => set({ yearStart: v })} />
          </Field>
          <Field label="Letzter Schultag (iCal)">
            <TextInput type="date" value={s.yearEnd} onCommit={(v) => set({ yearEnd: v })} />
          </Field>
        </div>
      </div>
      <div className="panel">
        <div className="panel__head">
          <h3>Regelparameter</h3>
        </div>
        <div className="panel__body form-grid">
          <Field label="Unter-/Mittelstufe bis Jahrgang" hint="Bis hierhin gilt: keine Hohlstunden (HC-07)">
            <NumberInput value={s.lowerGradesUpTo} min={1} max={13} onCommit={(v) => set({ lowerGradesUpTo: v })} />
          </Field>
          <Field label="Max. Stunden/Tag Unter-/Mittelstufe (SC-03)">
            <NumberInput value={s.maxDailyLower} min={1} max={12} onCommit={(v) => set({ maxDailyLower: v })} />
          </Field>
          <Field label="Max. Stunden/Tag Oberstufe (SC-03)">
            <NumberInput value={s.maxDailyUpper} min={1} max={12} onCommit={(v) => set({ maxDailyUpper: v })} />
          </Field>
          <Field label="Max. Stunden/Tag Lehrkräfte (SC-03)">
            <NumberInput value={s.maxDailyTeacher} min={1} max={12} onCommit={(v) => set({ maxDailyTeacher: v })} />
          </Field>
          <Field label="Hauptfächer bis einschl. Stunde (SC-04)">
            <NumberInput value={s.corePeriodsUpTo} min={1} max={12} onCommit={(v) => set({ corePeriodsUpTo: v })} />
          </Field>
        </div>
      </div>
      <div className="panel">
        <div className="panel__head">
          <h3>Gewichtung der weichen Regeln (Strafpunkte)</h3>
        </div>
        <div className="panel__body form-grid">
          {(Object.keys(WEIGHT_LABELS) as (keyof SoftWeights)[]).map((k) => (
            <Field key={k} label={WEIGHT_LABELS[k]}>
              <NumberInput value={s.weights[k]} min={0} max={100} onCommit={(v) => setW(k, v)} />
            </Field>
          ))}
        </div>
      </div>
      <div className="panel">
        <div className="panel__head">
          <h3>Schülerattribute</h3>
        </div>
        <div className="panel__body stack">
          <p className="small muted">Attribute steuern die regelbasierte Teilgruppen-Zuweisung. Sensible Attribute (Art. 9 DSGVO) werden nur der Schulleitung angezeigt und ihr Abruf protokolliert.</p>
          <div className="table-wrap">
            <table className="table table--dense">
              <thead>
                <tr>
                  <th>Schlüssel</th>
                  <th>Bezeichnung</th>
                  <th>Werte (Komma-getrennt)</th>
                  <th>Sensibel</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {data.attributeDefs.map((a) => (
                  <tr key={a.key}>
                    <td className="mono">{a.key}</td>
                    <td>
                      <TextInput value={a.label} onCommit={(v) => patch({ attributeDefs: data.attributeDefs.map((x) => (x.key === a.key ? { ...x, label: v } : x)) })} />
                    </td>
                    <td>
                      <TextInput value={a.options.join(', ')} onCommit={(v) => patch({ attributeDefs: data.attributeDefs.map((x) => (x.key === a.key ? { ...x, options: v.split(',').map((o) => o.trim()).filter(Boolean) } : x)) })} />
                    </td>
                    <td>
                      <input type="checkbox" checked={a.sensitive} onChange={(e) => patch({ attributeDefs: data.attributeDefs.map((x) => (x.key === a.key ? { ...x, sensitive: e.target.checked } : x)) })} />
                    </td>
                    <td>
                      <button className="btn btn--ghost btn--sm" onClick={() => patch({ attributeDefs: data.attributeDefs.filter((x) => x.key !== a.key) })}>
                        entfernen
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="row">
            <TextInput
              className="input input--inline"
              placeholder="Neues Attribut, z. B. sprachniveau"
              value=""
              onCommit={(v) => {
                const key = v.trim().toLowerCase().replace(/[^a-z0-9äöüß]+/g, '_');
                if (!key || data.attributeDefs.some((a) => a.key === key)) return;
                patch({ attributeDefs: [...data.attributeDefs, { key, label: v.trim(), options: [], sensitive: false }] });
              }}
            />
            <span className="tiny muted">Eingabe mit Enter bestätigen</span>
          </div>
        </div>
      </div>
      <div className="panel">
        <div className="panel__head">
          <h3>Daten</h3>
        </div>
        <div className="panel__body stack">
          <p className="small muted">Alle Daten liegen ausschließlich lokal in diesem Browser (localStorage). Für Backups oder den Wechsel des Geräts die JSON-Sicherung nutzen.</p>
          <div className="row">
            <button className="btn" onClick={() => downloadText(`stundenplan-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data, null, 1), 'application/json')}>
              <Download /> Sicherung (JSON)
            </button>
            <button className="btn" onClick={importJson}>
              <Upload /> Sicherung laden
            </button>
            <button className="btn" onClick={() => setConfirm('demo')}>
              <Sparkles /> Beispielschule laden
            </button>
            <button className="btn btn--danger" onClick={() => setConfirm('reset')}>
              <RotateCcw /> Alles leeren
            </button>
          </div>
        </div>
      </div>
      <div className="panel">
        <div className="panel__head">
          <h3>Audit-Log (Zugriffe auf sensible Attribute)</h3>
        </div>
        <div className="panel__body small">
          {data.auditLog.length === 0 && <span className="muted">Noch keine Einträge.</span>}
          {data.auditLog.slice(0, 30).map((e, i) => (
            <div key={i} className="row" style={{ gap: 10 }}>
              <span className="muted num">{new Date(e.ts).toLocaleString('de-DE')}</span>
              <span>{e.actor}</span>
              <span className="muted">{e.action}</span>
            </div>
          ))}
        </div>
      </div>
      {confirm === 'demo' && <ConfirmDialog title="Beispielschule laden?" text="Die aktuellen Daten werden durch das Gymnasium am Stadtpark (13 Klassen, 26 Lehrkräfte, fertiger Entwurf) ersetzt." confirmLabel="Laden" onCancel={() => setConfirm(null)} onConfirm={() => { replaceData(demoSchoolWithPlan()); setConfirm(null); toast('Beispielschule geladen.', 'ok'); }} />}
      {confirm === 'reset' && <ConfirmDialog title="Alle Daten löschen?" danger text="Stammdaten, Lerngruppen und alle Entwürfe werden entfernt. Vorher ggf. eine JSON-Sicherung anlegen." confirmLabel="Alles leeren" onCancel={() => setConfirm(null)} onConfirm={() => { replaceData(emptySchool()); setConfirm(null); toast('Alle Daten gelöscht.', 'ok'); }} />}
    </div>
  );
}
