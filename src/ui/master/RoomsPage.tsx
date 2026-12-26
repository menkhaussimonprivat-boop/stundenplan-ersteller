import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useStore, uid } from '../../store/store';
import type { Room } from '../../domain/types';
import { ConfirmDialog, NumberInput, TextInput } from '../common';
import { CalcTh, InputGuide } from '../kinds';

export function RoomsPage() {
  const rooms = useStore((s) => s.data.rooms);
  const roomTypes = useStore((s) => s.data.roomTypes);
  const classes = useStore((s) => s.data.classes);
  const upsert = useStore((s) => s.upsert);
  const remove = useStore((s) => s.remove);
  const patch = useStore((s) => s.patch);
  const [del, setDel] = useState<Room | null>(null);
  const [newType, setNewType] = useState('');

  const set = (r: Room, p: Partial<Room>) => upsert('rooms', { ...r, ...p });
  const add = () => upsert('rooms', { id: uid('r'), name: `R${rooms.length + 1}`, capacity: 30, type: 'standard', parallelCapacity: 1 });
  const sorted = [...rooms].sort((a, b) => a.name.localeCompare(b.name, 'de', { numeric: true }));

  return (
    <div className="stack stack--lg">
      <div className="row row--between">
        <InputGuide
          items={{
            input: 'Name, Typ und Plätze jedes Raums. Eine teilbare Dreifach-Sporthalle bekommt „gleichzeitig nutzbar = 3“. Der Standort ist freiwillig.',
            calc: 'Welche Klasse hier ihren Stammraum hat (gewählt unter „Klassen“). Die Raumverteilung im Plan übernimmt der Solver.',
          }}
        />
        <button className="btn btn--primary" onClick={add}>
          <Plus /> Raum
        </button>
      </div>
      <div className="panel panel__body--flush table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Raum</th>
              <th>Typ</th>
              <th className="num">Plätze</th>
              <th className="num">Gleichzeitig nutzbar</th>
              <th>Standort / Gebäude</th>
              <CalcTh>Stammraum von</CalcTh>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((r) => (
              <tr key={r.id}>
                <td>
                  <TextInput value={r.name} onCommit={(v) => set(r, { name: v })} style={{ width: 130 }} />
                </td>
                <td>
                  <select className="select" value={r.type} onChange={(e) => set(r, { type: e.target.value })}>
                    {roomTypes.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="num">
                  <NumberInput value={r.capacity} min={1} max={500} onCommit={(v) => set(r, { capacity: v })} style={{ width: 70 }} />
                </td>
                <td className="num">
                  <NumberInput value={r.parallelCapacity} min={1} max={6} onCommit={(v) => set(r, { parallelCapacity: v })} style={{ width: 60 }} />
                </td>
                <td>
                  <TextInput value={r.building ?? ''} placeholder="–" onCommit={(v) => set(r, { building: v || undefined })} />
                </td>
                <td className="small calc">{classes.filter((c) => c.roomId === r.id).map((c) => c.name).join(', ') || '–'}</td>
                <td>
                  <button className="btn btn--ghost btn--icon btn--sm" onClick={() => setDel(r)} aria-label="Löschen">
                    <Trash2 />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="panel">
        <div className="panel__head">
          <h3>Raumtypen</h3>
        </div>
        <div className="panel__body stack">
          <div className="wrap">
            {roomTypes.map((t) => (
              <span key={t.id} className="pill">
                {t.label} <span className="faint">({rooms.filter((r) => r.type === t.id).length})</span>
                {t.id !== 'standard' && !rooms.some((r) => r.type === t.id) && (
                  <button className="btn btn--ghost btn--sm" style={{ padding: '0 4px' }} onClick={() => patch({ roomTypes: roomTypes.filter((x) => x.id !== t.id) })} aria-label={`${t.label} entfernen`}>
                    ×
                  </button>
                )}
              </span>
            ))}
          </div>
          <div className="row">
            <input className="input input--inline" placeholder="Neuer Raumtyp, z. B. Werkraum" value={newType} onChange={(e) => setNewType(e.target.value)} aria-label="Neuer Raumtyp" />
            <button
              className="btn"
              disabled={!newType.trim()}
              onClick={() => {
                const id = newType.trim().toLowerCase().replace(/[^a-z0-9äöüß]+/g, '-');
                if (roomTypes.some((t) => t.id === id)) return;
                patch({ roomTypes: [...roomTypes, { id, label: newType.trim() }] });
                setNewType('');
              }}
            >
              Hinzufügen
            </button>
          </div>
        </div>
      </div>
      {del && (
        <ConfirmDialog title={`Raum ${del.name} löschen?`} danger confirmLabel="Löschen" text="Platzierte Stunden in diesem Raum verlieren ihre Raumzuweisung." onCancel={() => setDel(null)} onConfirm={() => { remove('rooms', del.id); setDel(null); }} />
      )}
    </div>
  );
}
