import { useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useStore } from '../../store/store';
import type { BaseClass } from '../../domain/types';
import { TRACK_KEY } from '../../domain/types';
import { classSize, isSummary, restCount, valueCount } from '../../domain/headcount';
import { addTrack, gradeTracks, isMixed, removeTrack, renameTrack, setGradeTrack, trackMissing, trackNames } from '../../domain/tracks';
import { ConfirmDialog, NumberInput, Pill, TextInput, classSort, useToast } from '../common';
import { CalcTh, KindTag } from '../kinds';

/** Zweige der Schule und die Jahrgänge, in denen es sie gibt. */
export function TracksPanel() {
  const data = useStore((s) => s.data);
  const patch = useStore((s) => s.patch);
  const toast = useToast();
  const names = trackNames(data);
  const grades = useMemo(() => [...data.curricula].sort((a, b) => a.grade - b.grade), [data.curricula]);
  const [ask, setAsk] = useState<{ track: string; grade?: number } | null>(null);

  const free = (name: string, self?: string) => {
    if (!names.some((n) => n !== self && n.toLowerCase() === name.toLowerCase())) return true;
    toast(`Den Zweig „${name}“ gibt es schon.`, 'bad');
    return false;
  };
  const add = (v: string) => {
    const name = v.trim();
    if (name && free(name)) patch(addTrack(data, name));
  };
  const rename = (from: string, v: string) => {
    const to = v.trim();
    if (to && to !== from && free(to, from)) patch(renameTrack(data, from, to));
  };
  const toggle = (grade: number, track: string) => {
    const own = data.curricula.find((c) => c.grade === grade)?.trackHours?.[track];
    if (own && Object.keys(own).length) setAsk({ track, grade });
    else patch(setGradeTrack(data, grade, track, !own));
  };

  return (
    <div className="panel">
      <div className="panel__head">
        <h3>Zweige</h3>
        <KindTag kind="input" />
      </div>
      <div className="panel__body stack">
        <p className="small muted" style={{ maxWidth: '80ch' }}>
          Nur nötig, wenn Schüler desselben Jahrgangs unterschiedliche Stunden haben, zum Beispiel sprachlich und naturwissenschaftlich, oder Englisch als erste und als zweite Fremdsprache. Wähle die Jahrgänge, dann bekommt die Tabelle unten je Zweig eine Spalte.
        </p>
        {names.map((t) => (
          <div key={t} className="row">
            <TextInput value={t} onCommit={(v) => rename(t, v)} className="input input--inline" aria-label={`Name des Zweigs ${t}`} />
            <div className="wrap">
              {grades.map((g) => {
                const on = !!g.trackHours && t in g.trackHours;
                return (
                  <button key={g.grade} className={`btn btn--sm ${on ? 'btn--primary' : ''}`} aria-pressed={on} onClick={() => toggle(g.grade, t)}>
                    Jg. {g.grade}
                  </button>
                );
              })}
            </div>
            <button className="btn btn--ghost btn--icon btn--sm" onClick={() => setAsk({ track: t })} aria-label={`Zweig ${t} löschen`}>
              <Trash2 />
            </button>
          </div>
        ))}
        <div className="row">
          <TextInput key={names.length} className="input input--inline" placeholder="Neuer Zweig, z. B. Sprachlich" value="" onCommit={add} aria-label="Neuer Zweig" />
          <span className="tiny muted">Eingabe mit Enter bestätigen</span>
        </div>
      </div>
      {ask && (
        <ConfirmDialog
          title={ask.grade === undefined ? `Zweig „${ask.track}“ löschen?` : `„${ask.track}“ aus Jahrgang ${ask.grade} entfernen?`}
          danger
          confirmLabel={ask.grade === undefined ? 'Löschen' : 'Entfernen'}
          text={
            ask.grade === undefined
              ? 'Seine Stunden in der Stundentafel und die Angaben der Klassen und Schüler zu diesem Zweig werden gelöscht. Kurse, die dadurch überflüssig sind, entfernst du danach mit „Anlegen“.'
              : 'Die abweichenden Stunden dieses Zweigs in diesem Jahrgang werden gelöscht.'
          }
          onCancel={() => setAsk(null)}
          onConfirm={() => {
            patch(ask.grade === undefined ? removeTrack(data, ask.track) : setGradeTrack(data, ask.grade, ask.track, false));
            setAsk(null);
          }}
        />
      )}
    </div>
  );
}

const MIXED = 'mixed';
const pure = (t: string) => `t:${t}`;

/** Welcher Zweig eine Klasse ist, bei gemischten Klassen mit der Schülerzahl je Zweig. */
export function ClassTracksPanel() {
  const data = useStore((s) => s.data);
  const upsert = useStore((s) => s.upsert);
  const classes = useMemo(() => data.classes.filter((c) => gradeTracks(data, c.grade).length).sort(classSort), [data]);
  if (!classes.length) return null;
  const columns = trackNames(data).filter((t) => classes.some((c) => gradeTracks(data, c.grade).includes(t)));
  const setMode = (c: BaseClass, v: string) =>
    upsert('classes', v === MIXED ? { ...c, track: undefined, mixedTracks: true } : { ...c, track: v.slice(2), mixedTracks: undefined });
  const mixedLists = classes.filter((c) => isMixed(data, c) && !isSummary(c));

  return (
    <div className="panel">
      <div className="panel__head">
        <h3>Zweig je Klasse</h3>
        <KindTag kind="input" />
      </div>
      <div className="panel__body panel__body--flush table-wrap">
        <table className="table table--dense">
          <thead>
            <tr>
              <th>Klasse</th>
              <th>Zweig</th>
              {columns.map((t) => (
                <th key={t} className="num">
                  {t}
                </th>
              ))}
              <CalcTh num title="Schüler der Klasse, für die noch kein Zweig eingetragen ist">ohne Zweig</CalcTh>
            </tr>
          </thead>
          <tbody>
            {classes.map((c) => {
              const own = gradeTracks(data, c.grade);
              const mixed = isMixed(data, c);
              const missing = trackMissing(data, c);
              const value = mixed ? MIXED : c.track !== undefined && (c.track === '' || own.includes(c.track)) ? pure(c.track) : '';
              const rest = restCount(data, c, TRACK_KEY);
              return (
                <tr key={c.id}>
                  <td>
                    <b>{c.name}</b> <span className="faint tiny">{classSize(data, c)} Schüler</span>
                  </td>
                  <td>
                    <div className="row">
                      <select className="select" style={{ width: 'auto' }} value={value} onChange={(e) => setMode(c, e.target.value)} aria-label={`Zweig der Klasse ${c.name}`}>
                        {value === '' && <option value="">– bitte wählen –</option>}
                        {own.map((t) => (
                          <option key={t} value={pure(t)}>
                            {t}
                          </option>
                        ))}
                        <option value={MIXED}>gemischt</option>
                        <option value={pure('')}>ohne Zweig (nur „alle“)</option>
                      </select>
                      {missing && <Pill kind="warn">{mixed ? 'Zahlen fehlen' : 'fehlt'}</Pill>}
                    </div>
                  </td>
                  {columns.map((t) => {
                    if (!own.includes(t)) return <td key={t} className="num faint">–</td>;
                    const n = valueCount(data, c, TRACK_KEY, t);
                    return mixed && isSummary(c) ? (
                      <td key={t} className="num">
                        <NumberInput
                          value={n}
                          min={0}
                          max={99}
                          onCommit={(v) => upsert('classes', { ...c, headcount: { ...c.headcount, counts: { ...c.headcount.counts, [TRACK_KEY]: { ...c.headcount.counts[TRACK_KEY], [t]: Math.round(v) } } } })}
                          style={{ width: 60 }}
                          aria-label={`${c.name}: Schüler im Zweig ${t}`}
                        />
                      </td>
                    ) : (
                      <td key={t} className="num calc">{n}</td>
                    );
                  })}
                  <td className={`num calc ${mixed && rest < 0 ? 'calc--bad' : ''}`}>{!mixed ? '–' : rest < 0 ? `${-rest} zu viel` : rest}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {mixedLists.length > 0 && (
        <div className="panel__body small muted">
          {mixedLists.map((c) => c.name).join(', ')}: Hier gibt es eine Namensliste. Den Zweig trägst du dort je Schüler ein (Reiter „Schüler“, Spalte „Zweig“), die Zahlen hier zählt die App.
        </div>
      )}
    </div>
  );
}
