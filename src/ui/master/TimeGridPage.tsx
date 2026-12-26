import { Plus, Trash2 } from 'lucide-react';
import { useStore } from '../../store/store';
import { DAY_NAMES, type TimeGrid } from '../../domain/types';
import { TextInput, useToast } from '../common';
import { InputGuide } from '../kinds';

export function TimeGridPage() {
  const grid = useStore((s) => s.data.grid);
  const patch = useStore((s) => s.patch);
  const toast = useToast();
  const update = (g: TimeGrid) => patch({ grid: g });

  const toggleDay = (d: number) => {
    const days = grid.days.includes(d) ? grid.days.filter((x) => x !== d) : [...grid.days, d].sort((a, b) => a - b);
    if (!days.length) return toast('Mindestens ein Unterrichtstag ist nötig.', 'bad');
    update({ ...grid, days });
  };
  const addPeriod = () => {
    const last = grid.periods[grid.periods.length - 1];
    const [h, m] = (last?.end ?? '07:45').split(':').map(Number);
    const start = new Date(2000, 0, 1, h, m + 5);
    const end = new Date(start.getTime() + 45 * 60000);
    const f = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    update({ ...grid, periods: [...grid.periods, { index: grid.periods.length + 1, start: f(start), end: f(end) }] });
  };
  const removeLast = () => {
    if (grid.periods.length <= 1) return;
    const periods = grid.periods.slice(0, -1);
    const breaksAfter = { ...grid.breaksAfter };
    delete breaksAfter[grid.periods.length];
    update({ ...grid, periods, breaksAfter, afternoonFrom: grid.afternoonFrom && grid.afternoonFrom > periods.length ? undefined : grid.afternoonFrom });
  };

  return (
    <div className="stack stack--lg">
      <InputGuide
        items={{
          input: 'Unterrichtstage, Stundenzeiten und Pausen eurer Schule. Übliche Zeiten sind schon vorausgefüllt, bitte anpassen.',
          calc: `${grid.periods.length * grid.days.length} mögliche Stunden pro Woche (${grid.days.length} Tage mit je ${grid.periods.length} Stunden).`,
        }}
      />
      <div className="panel">
        <div className="panel__head">
          <h3>Unterrichtstage</h3>
        </div>
        <div className="panel__body row" style={{ gap: 14 }}>
          {[0, 1, 2, 3, 4, 5].map((d) => (
            <label key={d} className="row" style={{ gap: 6 }}>
              <input type="checkbox" checked={grid.days.includes(d)} onChange={() => toggleDay(d)} /> {DAY_NAMES[d]}
            </label>
          ))}
        </div>
      </div>
      <div className="panel">
        <div className="panel__head">
          <h3>Stunden und Pausen</h3>
          <div className="row">
            <button className="btn btn--sm" onClick={addPeriod}>
              <Plus /> Stunde anhängen
            </button>
            <button className="btn btn--sm btn--danger" onClick={removeLast} disabled={grid.periods.length <= 1}>
              <Trash2 /> Letzte entfernen
            </button>
          </div>
        </div>
        <div className="panel__body panel__body--flush table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Stunde</th>
                <th>Beginn</th>
                <th>Ende</th>
                <th>Pause danach</th>
                <th>Nachmittag ab hier</th>
              </tr>
            </thead>
            <tbody>
              {grid.periods.map((p) => (
                <tr key={p.index}>
                  <td className="num">{p.index}.</td>
                  <td>
                    <TextInput type="time" className="input input--inline" value={p.start} onCommit={(v) => update({ ...grid, periods: grid.periods.map((x) => (x.index === p.index ? { ...x, start: v } : x)) })} />
                  </td>
                  <td>
                    <TextInput type="time" className="input input--inline" value={p.end} onCommit={(v) => update({ ...grid, periods: grid.periods.map((x) => (x.index === p.index ? { ...x, end: v } : x)) })} />
                  </td>
                  <td>
                    <TextInput
                      className="input"
                      placeholder="– keine –"
                      value={grid.breaksAfter[p.index] ?? ''}
                      onCommit={(v) => {
                        const breaksAfter = { ...grid.breaksAfter };
                        if (v.trim()) breaksAfter[p.index] = v.trim();
                        else delete breaksAfter[p.index];
                        update({ ...grid, breaksAfter });
                      }}
                    />
                  </td>
                  <td>
                    <input type="radio" name="afternoon" checked={grid.afternoonFrom === p.index} onChange={() => update({ ...grid, afternoonFrom: p.index })} aria-label={`Nachmittag ab ${p.index}. Stunde`} />
                    {grid.afternoonFrom === p.index && (
                      <button className="btn btn--ghost btn--sm" onClick={() => update({ ...grid, afternoonFrom: undefined })} style={{ marginLeft: 6 }}>
                        kein Nachmittag
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="panel__body small muted">
          Pausen sind keine Stunden und zählen nicht als Hohlstunde. Die Mittagspause sollte vor der ersten Nachmittagsstunde liegen; Doppelstunden darüber hinweg erhalten eine weiche Strafe.
        </div>
      </div>
      <div className="panel">
        <div className="panel__head">
          <h3>Schnelle Vorlagen</h3>
        </div>
        <div className="panel__body row">
          <button className="btn btn--sm" onClick={() => update({ ...grid, periods: Array.from({ length: 6 }, (_, i) => ({ index: i + 1, start: ['08:00', '08:50', '09:55', '10:45', '11:50', '12:40'][i], end: ['08:45', '09:35', '10:40', '11:30', '12:35', '13:25'][i] })), breaksAfter: { 2: 'Große Pause', 4: 'Pause' }, afternoonFrom: undefined })}>
            Halbtag, 6 Stunden
          </button>
          <button className="btn btn--sm" onClick={() => update({ ...grid, periods: Array.from({ length: 9 }, (_, i) => ({ index: i + 1, start: ['07:50', '08:40', '09:45', '10:35', '11:35', '12:25', '14:00', '14:50', '15:40'][i], end: ['08:35', '09:25', '10:30', '11:20', '12:20', '13:10', '14:45', '15:35', '16:25'][i] })), breaksAfter: { 2: 'Große Pause', 4: 'Pause', 6: 'Mittagspause' }, afternoonFrom: 7 })}>
            Ganztag, 9 Stunden
          </button>
          <button className="btn btn--sm" onClick={() => update({ ...grid, periods: Array.from({ length: 10 }, (_, i) => ({ index: i + 1, start: ['07:45', '08:35', '09:40', '10:30', '11:30', '12:20', '13:10', '14:00', '14:50', '15:40'][i], end: ['08:30', '09:20', '10:25', '11:15', '12:15', '13:05', '13:55', '14:45', '15:35', '16:25'][i] })), breaksAfter: { 2: 'Große Pause', 4: 'Pause', 6: 'Mittagspause' }, afternoonFrom: 7 })}>
            Ganztag, 10 Stunden
          </button>
        </div>
      </div>
    </div>
  );
}
