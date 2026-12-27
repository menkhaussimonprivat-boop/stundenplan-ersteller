import { useMemo, useState } from 'react';
import { Download, DoorOpen } from 'lucide-react';
import { useStore, selectLivePlacements, type Role } from '../../store/store';
import { useModel } from '../hooks';
import { buildCells } from '../board/cells';
import { Grid } from '../board/Grid';
import { buildOccupancy, roomBlocked, toPlacementMap } from '../../domain/validate';
import { buildIcs } from '../../domain/exports';
import { DAY_NAMES, slotKey } from '../../domain/types';
import { AvailabilityMatrix, TEACHER_STATES } from '../master/TeachersPage';
import { EmptyState, Field, Pill, classSort, downloadText, useToast } from '../common';

/** Rollenansichten (RBAC-Konzept): Lehrkraft und Schüler sehen nur den freigegebenen Live-Plan. */
export function RoleHome({ role }: { role: Exclude<Role, { kind: 'admin' }> }) {
  const model = useModel();
  const data = useStore((s) => s.data);
  const live = useStore(selectLivePlacements);
  const liveScenario = data.scenarios.find((s) => s.id === data.liveScenarioId);
  const upsert = useStore((s) => s.upsert);
  const toast = useToast();
  const classes = useMemo(() => [...data.classes].sort(classSort), [data.classes]);
  const teacher = role.kind === 'teacher' ? model.teacherById.get(role.teacherId) : undefined;
  const student = role.kind === 'student' ? model.studentById.get(role.studentId) : undefined;
  const [tab, setTab] = useState<'mine' | 'classes' | 'rooms' | 'free' | 'wishes'>('mine');
  const [classId, setClassId] = useState(student?.classId ?? classes[0]?.id ?? '');
  const [roomId, setRoomId] = useState(data.rooms[0]?.id ?? '');
  const [freeDay, setFreeDay] = useState(data.grid.days[0] ?? 0);
  const [freePeriod, setFreePeriod] = useState(1);
  const placements = live ?? [];

  const mineCells = useMemo(() => buildCells(model, placements, role.kind === 'teacher' ? 'teacher' : 'student', role.kind === 'teacher' ? role.teacherId : role.studentId), [model, placements, role]);
  const classCells = useMemo(() => buildCells(model, placements, 'class', classId), [model, placements, classId]);
  const roomCells = useMemo(() => buildCells(model, placements, 'room', roomId), [model, placements, roomId]);
  const freeRooms = useMemo(() => {
    const occ = buildOccupancy(model, toPlacementMap(placements));
    const key = slotKey(freeDay, freePeriod);
    return data.rooms.filter((r) => !roomBlocked(r, [key]) && (occ.roomSlots.get(r.id)?.get(key) ?? 0) < r.parallelCapacity).sort((a, b) => a.type.localeCompare(b.type) || a.name.localeCompare(b.name, 'de', { numeric: true }));
  }, [model, placements, data.rooms, freeDay, freePeriod]);

  const name = teacher?.name ?? (student ? `${student.firstName} ${student.lastName}` : '');
  const myGroups = student ? (model.studentGroups.get(student.id) ?? []).map((g) => model.groupById.get(g)).filter((g) => !!g) : [];

  const tabs: [typeof tab, string][] = role.kind === 'teacher' ? [['mine', 'Mein Stundenplan'], ['classes', 'Klassenpläne'], ['rooms', 'Raumbelegung'], ['free', 'Freie Räume'], ['wishes', 'Meine Wünsche']] : [['mine', 'Mein Stundenplan'], ['classes', 'Klassenplan']];

  return (
    <div className="page">
      <div className="page__head">
        <div>
          <h1>{role.kind === 'teacher' ? 'Lehrkraft' : 'Schüler'}: {name}</h1>
          <p>
            {liveScenario ? (
              <>
                Freigegebener Plan <b>{liveScenario.name}</b>
                {student && ` · Klasse ${model.classById.get(student.classId)?.name} · Kurse: ${myGroups.filter((g) => !g.classId).map((g) => g.name).join(', ') || 'keine'}`}
              </>
            ) : (
              'Die Schulleitung hat noch keinen Plan freigegeben.'
            )}
          </p>
        </div>
        {live && (
          <button className="btn" onClick={() => downloadText(`stundenplan-${name.replace(/\s+/g, '_')}.ics`, buildIcs(model, placements, role.kind === 'teacher' ? 'teacher' : 'student', role.kind === 'teacher' ? role.teacherId : role.studentId, `Stundenplan ${name}`), 'text/calendar')}>
            <Download /> Kalender (.ics)
          </button>
        )}
      </div>
      <nav className="subnav">
        {tabs.map(([id, label]) => (
          <button key={id} className="subnav__item" aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </nav>
      {!live && tab !== 'wishes' ? (
        <EmptyState title="Noch kein freigegebener Stundenplan" text="Sobald die Schulleitung einen Entwurf live schaltet, erscheint er hier. Lehrkräfte können schon jetzt ihre Sperrzeiten und Wünsche eintragen." />
      ) : (
        <>
          {tab === 'mine' && <Grid grid={data.grid} cells={mineCells} readOnly />}
          {tab === 'classes' && (
            <div className="stack">
              {role.kind === 'teacher' && (
                <select className="select" style={{ width: 'auto' }} value={classId} onChange={(e) => setClassId(e.target.value)} aria-label="Klasse">
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              )}
              <p className="small muted">{student ? 'Der Klassenplan zeigt alle Gruppen der Klasse; dein persönlicher Plan enthält nur deine Kurse.' : 'Klassenplan mit allen Teilgruppen und Schienen.'}</p>
              <Grid grid={data.grid} cells={classCells} readOnly />
            </div>
          )}
          {tab === 'rooms' && (
            <div className="stack">
              <select className="select" style={{ width: 'auto' }} value={roomId} onChange={(e) => setRoomId(e.target.value)} aria-label="Raum">
                {[...data.rooms].sort((a, b) => a.name.localeCompare(b.name, 'de', { numeric: true })).map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} · {data.roomTypes.find((t) => t.id === r.type)?.label}
                  </option>
                ))}
              </select>
              <Grid grid={data.grid} cells={roomCells} readOnly />
            </div>
          )}
          {tab === 'free' && (
            <div className="panel">
              <div className="panel__head">
                <h3>
                  <DoorOpen size={16} style={{ verticalAlign: '-3px' }} /> Freie-Räume-Finder
                </h3>
                <div className="row">
                  <select className="select" style={{ width: 'auto' }} value={freeDay} onChange={(e) => setFreeDay(Number(e.target.value))} aria-label="Tag">
                    {data.grid.days.map((d) => (
                      <option key={d} value={d}>
                        {DAY_NAMES[d]}
                      </option>
                    ))}
                  </select>
                  <select className="select" style={{ width: 'auto' }} value={freePeriod} onChange={(e) => setFreePeriod(Number(e.target.value))} aria-label="Stunde">
                    {data.grid.periods.map((p) => (
                      <option key={p.index} value={p.index}>
                        {p.index}. Stunde ({p.start}–{p.end})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="panel__body">
                {freeRooms.length === 0 ? (
                  <span className="muted">Kein Raum frei.</span>
                ) : (
                  <div className="wrap">
                    {freeRooms.map((r) => (
                      <Pill key={r.id} kind="ok">
                        {r.name} · {data.roomTypes.find((t) => t.id === r.type)?.label} · {r.capacity} Plätze{r.building ? ` · ${r.building}` : ''}
                      </Pill>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}
      {tab === 'wishes' && teacher && (
        <div className="panel">
          <div className="panel__head">
            <h3>Sperrzeiten & Wünsche für die Planungsphase</h3>
          </div>
          <div className="panel__body stack">
            <p className="small muted" style={{ maxWidth: '70ch' }}>
              „Gesperrt“ wird als harte Regel behandelt (z. B. Abordnung, Teilzeit-Tag) und sollte mit der Schulleitung abgestimmt sein. „Wunschfrei“ berücksichtigt der Solver als weiches Kriterium, wenn es der Plan zulässt.
            </p>
            <AvailabilityMatrix states={TEACHER_STATES} grid={data.grid} value={teacher.availability} onChange={(v) => { upsert('teachers', { ...teacher, availability: v }); }} />
            <Field label="Hinweis an die Planung (z. B. Raumwunsch)">
              <input className="input" defaultValue={teacher.note ?? ''} onBlur={(e) => { if (e.target.value !== (teacher.note ?? '')) { upsert('teachers', { ...teacher, note: e.target.value }); toast('Gespeichert.', 'ok'); } }} />
            </Field>
          </div>
        </div>
      )}
    </div>
  );
}
