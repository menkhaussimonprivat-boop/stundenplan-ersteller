import { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useStore, uid } from '../../store/store';
import type { BaseClass } from '../../domain/types';
import { ConfirmDialog, NumberInput, TextInput, classSort } from '../common';

export function ClassesPage() {
  const classes = useStore((s) => s.data.classes);
  const teachers = useStore((s) => s.data.teachers);
  const rooms = useStore((s) => s.data.rooms);
  const students = useStore((s) => s.data.students);
  const groups = useStore((s) => s.data.groups);
  const upsert = useStore((s) => s.upsert);
  const remove = useStore((s) => s.remove);
  const [del, setDel] = useState<BaseClass | null>(null);
  const sorted = useMemo(() => [...classes].sort(classSort), [classes]);
  const set = (c: BaseClass, p: Partial<BaseClass>) => upsert('classes', { ...c, ...p });

  return (
    <div className="stack">
      <div className="row row--between">
        <p className="muted small" style={{ maxWidth: '70ch' }}>
          Die Stammklasse ist der administrative Verband. Jahrgänge bis zur eingestellten Grenze (Einstellungen) gelten als Unter-/Mittelstufe ohne Hohlstunden (HC-07). Der Stammraum wird für Unterricht im Klassenverband bevorzugt.
        </p>
        <button className="btn btn--primary" onClick={() => upsert('classes', { id: uid('c'), name: 'Neu', grade: 5 })}>
          <Plus /> Klasse
        </button>
      </div>
      <div className="panel panel__body--flush table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Klasse</th>
              <th className="num">Jahrgang</th>
              <th>Klassenlehrkraft</th>
              <th>Stammraum</th>
              <th className="num">Schüler</th>
              <th className="num">Klassenkurse</th>
              <th className="num">Wochenstunden</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((c) => {
              const cg = groups.filter((g) => g.classId === c.id);
              return (
                <tr key={c.id}>
                  <td>
                    <TextInput value={c.name} onCommit={(v) => set(c, { name: v })} style={{ width: 90 }} />
                  </td>
                  <td className="num">
                    <NumberInput value={c.grade} min={1} max={13} onCommit={(v) => set(c, { grade: v })} style={{ width: 64 }} />
                  </td>
                  <td>
                    <select className="select" value={c.teacherId ?? ''} onChange={(e) => set(c, { teacherId: e.target.value || undefined })}>
                      <option value="">–</option>
                      {[...teachers].sort((a, b) => a.name.localeCompare(b.name)).map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.short} · {t.name}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <select className="select" value={c.roomId ?? ''} onChange={(e) => set(c, { roomId: e.target.value || undefined })}>
                      <option value="">–</option>
                      {rooms.filter((r) => r.type === 'standard').map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name} ({r.capacity})
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="num">{students.filter((s) => s.classId === c.id).length}</td>
                  <td className="num">{cg.length}</td>
                  <td className="num">{cg.reduce((a, g) => a + g.weeklyHours, 0)}</td>
                  <td>
                    <button className="btn btn--ghost btn--icon btn--sm" onClick={() => setDel(c)} aria-label="Löschen">
                      <Trash2 />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {del && (
        <ConfirmDialog
          title={`Klasse ${del.name} löschen?`}
          danger
          confirmLabel="Löschen"
          text={`${students.filter((s) => s.classId === del.id).length} Schüler und ${groups.filter((g) => g.classId === del.id).length} Klassenkurse werden mit gelöscht.`}
          onCancel={() => setDel(null)}
          onConfirm={() => {
            remove('classes', del.id);
            setDel(null);
          }}
        />
      )}
    </div>
  );
}
