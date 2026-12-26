import { Plus } from 'lucide-react';
import { useStore } from '../../store/store';
import { GENDER_ATTRIBUTE, TRACK_KEY, type AttributeDef } from '../../domain/types';
import { renameOption } from '../../domain/headcount';
import { TextInput } from '../common';

export function AttributesEditor() {
  const data = useStore((s) => s.data);
  const patch = useStore((s) => s.patch);

  const setOptions = (a: AttributeDef, text: string) => {
    const options = [...new Set(text.split(',').map((o) => o.trim()).filter(Boolean))];
    const changed = options.map((o, i) => [a.options[i], o] as const).filter(([x, y]) => x !== y);
    // Genau ein Wert anders geschrieben: umbenennen, damit eingetragene Zahlen erhalten bleiben
    if (options.length === a.options.length && changed.length === 1) return patch(renameOption(data, a.key, changed[0][0], changed[0][1]));
    patch({ attributeDefs: data.attributeDefs.map((x) => (x.key === a.key ? { ...x, options } : x)) });
  };

  return (
    <div className="panel">
      <div className="panel__head">
        <h3>Merkmale der Schüler</h3>
      </div>
      <div className="panel__body stack">
        <p className="small muted">Merkmale wie Religion oder 2. Fremdsprache brauchst du, um Teilgruppen zu bilden. Sie gelten für Sammelzahlen und für Namenslisten. Sensible Merkmale (Art. 9 DSGVO) sieht nur die Schulleitung, ihr Abruf in der Namensliste wird protokolliert. Zweige legst du unter „Stundentafel“ an.</p>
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
              {data.attributeDefs.filter((a) => a.key !== TRACK_KEY).map((a) => (
                <tr key={a.key}>
                  <td className="mono">{a.key}</td>
                  <td>
                    <TextInput value={a.label} onCommit={(v) => patch({ attributeDefs: data.attributeDefs.map((x) => (x.key === a.key ? { ...x, label: v } : x)) })} />
                  </td>
                  <td>
                    <TextInput value={a.options.join(', ')} onCommit={(v) => setOptions(a, v)} />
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
            {!data.attributeDefs.some((a) => a.key === GENDER_ATTRIBUTE.key) && (
              <button className="btn" onClick={() => patch({ attributeDefs: [{ ...GENDER_ATTRIBUTE }, ...data.attributeDefs] })}>
                <Plus /> Geschlecht
              </button>
            )}
          <TextInput
            key={data.attributeDefs.length} // leert das Feld nach dem Anlegen
            className="input input--inline"
            placeholder="Neues Merkmal, z. B. Sprachniveau"
            value=""
            onCommit={(v) => {
              const key = v.trim().toLowerCase().replace(/[^a-z0-9äöüß]+/g, '_');
              if (!key || key === TRACK_KEY || data.attributeDefs.some((a) => a.key === key)) return;
              patch({ attributeDefs: [...data.attributeDefs, { key, label: v.trim(), options: [], sensitive: false }] });
            }}
          />
          <span className="tiny muted">Eingabe mit Enter bestätigen</span>
        </div>
      </div>
    </div>
  );
}
