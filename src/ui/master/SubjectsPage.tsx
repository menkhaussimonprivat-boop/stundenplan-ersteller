import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useStore, uid } from '../../store/store';
import type { Subject } from '../../domain/types';
import { ConfirmDialog, TextInput } from '../common';

export function SubjectsPage() {
  const subjects = useStore((s) => s.data.subjects);
  const roomTypes = useStore((s) => s.data.roomTypes);
  const groups = useStore((s) => s.data.groups);
  const upsert = useStore((s) => s.upsert);
  const remove = useStore((s) => s.remove);
  const [del, setDel] = useState<Subject | null>(null);

  const add = () => {
    upsert('subjects', { id: uid('sub'), name: 'Neues Fach', short: 'NF', color: '#6b7280', roomType: 'standard', doubleLessons: false, core: false, groupMode: 'class' });
  };
  const set = (s: Subject, p: Partial<Subject>) => upsert('subjects', { ...s, ...p });

  return (
    <div className="stack">
      <div className="row row--between">
        <p className="muted small" style={{ maxWidth: '70ch' }}>
          Der Raumtyp bestimmt, in welchen Räumen ein Fach geplant werden darf (HC-04). Hauptfächer werden bevorzugt vormittags gelegt (SC-04). „Teilgruppen“ sind Fächer, die nicht im Klassenverband stattfinden (Religion/Ethik, Wahlpflicht) – sie werden nicht automatisch als Klassenkurs angelegt. Fächer derselben Familie gelten in der Stundentafel als Alternativen.
        </p>
        <button className="btn btn--primary" onClick={add}>
          <Plus /> Fach
        </button>
      </div>
      <div className="panel panel__body--flush table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Farbe</th>
              <th>Name</th>
              <th>Kürzel</th>
              <th>Raumtyp</th>
              <th>Doppelstunden</th>
              <th>Hauptfach</th>
              <th>Organisation</th>
              <th>Familie</th>
              <th className="num">Gruppen</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {subjects.map((s) => (
              <tr key={s.id}>
                <td>
                  <input type="color" className="input" value={s.color} onChange={(e) => set(s, { color: e.target.value })} aria-label="Farbe" />
                </td>
                <td>
                  <TextInput value={s.name} onCommit={(v) => set(s, { name: v })} />
                </td>
                <td>
                  <TextInput value={s.short} onCommit={(v) => set(s, { short: v })} style={{ width: 70 }} />
                </td>
                <td>
                  <select className="select" value={s.roomType} onChange={(e) => set(s, { roomType: e.target.value })}>
                    {roomTypes.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </td>
                <td>
                  <input type="checkbox" checked={s.doubleLessons} onChange={(e) => set(s, { doubleLessons: e.target.checked })} />
                </td>
                <td>
                  <input type="checkbox" checked={s.core} onChange={(e) => set(s, { core: e.target.checked })} />
                </td>
                <td>
                  <select className="select" value={s.groupMode} onChange={(e) => set(s, { groupMode: e.target.value as Subject['groupMode'] })}>
                    <option value="class">Klassenverband</option>
                    <option value="subgroup">Teilgruppen</option>
                  </select>
                </td>
                <td>
                  <TextInput value={s.family ?? ''} placeholder="–" onCommit={(v) => set(s, { family: v.trim() || undefined })} style={{ width: 140 }} />
                </td>
                <td className="num">{groups.filter((g) => g.subjectId === s.id).length}</td>
                <td>
                  <button className="btn btn--ghost btn--icon btn--sm" onClick={() => setDel(s)} aria-label="Löschen">
                    <Trash2 />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {del && (
        <ConfirmDialog
          title={`${del.name} löschen?`}
          danger
          text={`Alle ${groups.filter((g) => g.subjectId === del.id).length} Lerngruppen dieses Fachs werden mit gelöscht.`}
          confirmLabel="Löschen"
          onCancel={() => setDel(null)}
          onConfirm={() => {
            remove('subjects', del.id);
            setDel(null);
          }}
        />
      )}
    </div>
  );
}
