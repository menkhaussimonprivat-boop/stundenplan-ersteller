import { Fragment, useMemo, useState } from 'react';
import { EyeOff } from 'lucide-react';
import { useStore } from '../../store/store';
import { TRACK_KEY, type BaseClass, type ClassHeadcount } from '../../domain/types';
import { countList, isSummary, toList, toSummary } from '../../domain/headcount';
import { ConfirmDialog, EmptyState, NumberInput, classSort, useToast } from '../common';
import { CalcTh } from '../kinds';
import { AttributesEditor } from './AttributesEditor';

/** Schülerzahlen je Klasse: eintragen (Sammelangabe) oder aus der Namensliste gezählt. */
export function HeadcountTable() {
  const data = useStore((s) => s.data);
  const patch = useStore((s) => s.patch);
  const upsert = useStore((s) => s.upsert);
  const toast = useToast();
  const [ask, setAsk] = useState<{ to: 'summary' | 'list'; classes: BaseClass[] } | null>(null);
  const classes = useMemo(() => [...data.classes].sort(classSort), [data.classes]);
  const heads = useMemo(() => new Map(data.classes.map((c) => [c.id, c.headcount ?? countList(data, c.id)])), [data]);
  const attributeDefs = data.attributeDefs.filter((a) => a.key !== TRACK_KEY); // Zweige stehen bei der Stundentafel
  const listClasses = classes.filter((c) => !isSummary(c));
  const names = (list: BaseClass[]) => data.students.filter((s) => list.some((c) => c.id === s.classId)).length;

  const apply = (to: 'summary' | 'list', list: BaseClass[]) => {
    const { classes: cls, students, groups } = to === 'summary' ? toSummary(data, list.map((c) => c.id)) : toList(data, list[0].id);
    patch({ classes: cls, students, groups, ...(to === 'summary' && list.length === listClasses.length ? { settings: { ...data.settings, newClassMode: 'summary' as const } } : {}) });
    setAsk(null);
    if (to === 'summary') toast(list.length === 1 ? `Klasse ${list[0].name} führt jetzt nur noch Zahlen.` : `${list.length} Klassen führen jetzt nur noch Zahlen.`, 'ok');
  };
  /** Nur nachfragen, wenn etwas verloren geht. */
  const request = (to: 'summary' | 'list', list: BaseClass[]) => {
    const loses = to === 'summary' ? names(list) > 0 : (list[0].headcount?.total ?? 0) > 0;
    if (loses) setAsk({ to, classes: list });
    else apply(to, list);
  };
  const setHead = (c: BaseClass, h: ClassHeadcount) => upsert('classes', { ...c, headcount: h });
  const setMode = (m: 'list' | 'summary') => patch({ settings: { ...data.settings, newClassMode: m } });

  if (!classes.length) return <EmptyState title="Noch keine Klassen" text="Lege zuerst unter „Klassen“ deine Klassen an. Danach trägst du hier die Schülerzahlen ein." />;

  const rest = (h: ClassHeadcount, key: string, options: string[]) => h.total - options.reduce((n, o) => n + (h.counts[key]?.[o] ?? 0), 0);

  return (
    <div className="stack stack--lg">
      <div className="row row--between">
        <label className="row small">
          Neue Klassen erfassen mit
          <select className="select" style={{ width: 'auto' }} value={data.settings.newClassMode} onChange={(e) => setMode(e.target.value as 'list' | 'summary')}>
            <option value="summary">nur Zahlen</option>
            <option value="list">Namensliste</option>
          </select>
        </label>
        {listClasses.length > 0 && (
          <button className="btn btn--primary" onClick={() => request('summary', listClasses)}>
            <EyeOff /> {listClasses.length === classes.length ? 'Alle Klassen' : `Die übrigen ${listClasses.length} Klassen`} auf „nur Zahlen“ umstellen
          </button>
        )}
      </div>
      <div className="panel panel__body--flush table-wrap">
        <table className="table table--dense headcount">
          <thead>
            <tr>
              <th rowSpan={2}>Klasse</th>
              <th rowSpan={2}>Erfassung</th>
              <th rowSpan={2} className="num">Schüler gesamt</th>
              {attributeDefs.map((a) => (
                <th key={a.key} className="group-start" colSpan={a.options.length + 1}>
                  davon {a.label}
                </th>
              ))}
            </tr>
            <tr>
              {attributeDefs.map((a) => (
                <Fragment key={a.key}>
                  {a.options.map((o, i) => (
                    <th key={o} className={`num ${i === 0 ? 'group-start' : ''}`}>{o}</th>
                  ))}
                  <CalcTh num title="Schüler gesamt minus eingetragene Werte">ohne Angabe</CalcTh>
                </Fragment>
              ))}
            </tr>
          </thead>
          <tbody>
            {classes.map((c) => {
              const h = heads.get(c.id)!;
              const summary = isSummary(c);
              return (
                <tr key={c.id}>
                  <td><b>{c.name}</b></td>
                  <td>
                    <select className="select" style={{ width: 'auto' }} value={summary ? 'summary' : 'list'} onChange={(e) => request(e.target.value as 'summary' | 'list', [c])} aria-label={`Erfassung ${c.name}`}>
                      <option value="summary">nur Zahlen</option>
                      <option value="list">Namensliste</option>
                    </select>
                  </td>
                  <td className={`num ${summary ? '' : 'calc'}`}>
                    {summary ? <NumberInput value={h.total} min={0} max={99} onCommit={(v) => setHead(c, { ...h, total: Math.round(v) })} style={{ width: 60 }} aria-label={`${c.name}: Schüler gesamt`} /> : h.total}
                  </td>
                  {attributeDefs.map((a) => {
                    const r = rest(h, a.key, a.options);
                    return (
                      <Fragment key={a.key}>
                        {a.options.map((o, i) => (
                          <td key={o} className={`num ${i === 0 ? 'group-start' : ''} ${summary ? '' : 'calc'}`}>
                            {summary ? (
                              <NumberInput
                                value={h.counts[a.key]?.[o] ?? 0}
                                min={0}
                                max={99}
                                onCommit={(v) => setHead(c, { ...h, counts: { ...h.counts, [a.key]: { ...h.counts[a.key], [o]: Math.round(v) } } })}
                                style={{ width: 54 }}
                                aria-label={`${c.name}: ${a.label} ${o}`}
                              />
                            ) : (
                              (h.counts[a.key]?.[o] ?? 0)
                            )}
                          </td>
                        ))}
                        <td className={`num calc ${r < 0 ? 'calc--bad' : ''}`}>{r < 0 ? `${-r} zu viel` : r}</td>
                      </Fragment>
                    );
                  })}
                </tr>
              );
            })}
            <tr>
              <td className="calc"><b>Schule</b></td>
              <td className="calc" />
              <td className="calc num"><b>{classes.reduce((n, c) => n + heads.get(c.id)!.total, 0)}</b></td>
              {attributeDefs.map((a) => (
                <Fragment key={a.key}>
                  {a.options.map((o, i) => (
                    <td key={o} className={`calc num ${i === 0 ? 'group-start' : ''}`}>{classes.reduce((n, c) => n + (heads.get(c.id)!.counts[a.key]?.[o] ?? 0), 0)}</td>
                  ))}
                  <td className="calc num">{classes.reduce((n, c) => n + Math.max(0, rest(heads.get(c.id)!, a.key, a.options)), 0)}</td>
                </Fragment>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <div className="callout small stack">
        <p><b>Pflicht ist nur die Schülerzahl.</b> Die Merkmale brauchst du nur für Fächer, die in Teilgruppen laufen, zum Beispiel Religion oder die 2. Fremdsprache.</p>
        <p>Ohne Namen weiß die App nicht, wer welche Kurse kombiniert. Sie legt deshalb Kurse, die sich überschneiden könnten, nie gleichzeitig. Pläne für einzelne Schüler gibt es nur mit Namensliste. Sehr kleine Zahlen (z. B. 1 Schüler mit einem Bekenntnis) können trotzdem Rückschlüsse auf eine Person zulassen.</p>
      </div>
      <AttributesEditor />
      {ask?.to === 'summary' && (
        <ConfirmDialog
          title={`${names(ask.classes)} Namen löschen und nur Zahlen behalten?`}
          danger
          confirmLabel="Namen löschen"
          text="Die App zählt die Schüler und ihre Merkmale, übernimmt die Zahlen und die Gruppengrößen und löscht dann die Namen aus diesem Browser. Das lässt sich nicht rückgängig machen. Wenn du die Liste behalten willst, exportiere sie vorher als CSV."
          onCancel={() => setAsk(null)}
          onConfirm={() => apply('summary', ask.classes)}
        />
      )}
      {ask?.to === 'list' && (
        <ConfirmDialog
          title={`Klasse ${ask.classes[0].name} auf Namensliste umstellen?`}
          danger
          confirmLabel="Umstellen"
          text="Die eingetragenen Zahlen dieser Klasse und ihre Plätze in Teilgruppen werden entfernt. Danach trägst du die Schüler einzeln ein oder importierst sie als CSV."
          onCancel={() => setAsk(null)}
          onConfirm={() => apply('list', ask.classes)}
        />
      )}
    </div>
  );
}
