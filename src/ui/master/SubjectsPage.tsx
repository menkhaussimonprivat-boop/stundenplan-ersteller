import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useStore, uid } from '../../store/store';
import type { Subject } from '../../domain/types';
import { ConfirmDialog, TextInput } from '../common';
import { CalcTh, InputGuide } from '../kinds';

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
        <InputGuide
          items={{
            input: 'Name, Kürzel und Raumtyp jedes Fachs. „Teilgruppen“ wählst du für Fächer, die nicht im Klassenverband laufen (Religion/Ethik, 2. Fremdsprache). Fächer mit derselben Familie sind Alternativen: Ein Schüler besucht nur eines davon.',
            calc: 'Wie viele Lerngruppen es je Fach gibt. Beim Planen beachtet die App den Raumtyp (HC-04) und legt Hauptfächer möglichst auf den Vormittag (SC-04).',
          }}
        />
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
              <CalcTh num>Gruppen</CalcTh>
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
                <td className="num calc">{groups.filter((g) => g.subjectId === s.id).length}</td>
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
