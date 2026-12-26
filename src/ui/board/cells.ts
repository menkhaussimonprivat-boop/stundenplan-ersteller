import type { ID, Placement } from '../../domain/types';
import { slotKey } from '../../domain/types';
import type { PlanModel } from '../../domain/model';
import { relevantGroups, type Perspective } from '../../domain/perspective';

export { PERSPECTIVE_LABEL, relevantGroups, type Perspective } from '../../domain/perspective';

export interface CellRow {
  code: string;
  a: string;
  b: string;
  color: string;
}

export interface CellEntry {
  unitId: string;
  color: string;
  code: string;
  title: string;
  detail: string;
  band?: string;
  rows?: CellRow[];
  pinned?: boolean;
  forced?: boolean;
  hard?: boolean;
  part: 'single' | 'start' | 'end';
  tooltip: string;
}

export function buildCells(model: PlanModel, placements: Placement[], perspective: Perspective, entityId: ID, hardUnits?: Set<string>): Map<string, CellEntry[]> {
  const out = new Map<string, CellEntry[]>();
  if (!entityId) return out;
  for (const p of placements) {
    const unit = model.unitById.get(p.unitId);
    if (!unit) continue;
    const groups = relevantGroups(model, p, perspective, entityId);
    if (!groups.length) continue;
    const describe = (gid: ID): CellRow & { tooltip: string } => {
      const g = model.groupById.get(gid);
      const s = g ? model.subjectById.get(g.subjectId) : undefined;
      const teachers = (g?.teacherIds ?? []).map((t) => model.teacherById.get(t)).filter((t) => !!t);
      const tShort = teachers.map((t) => t.short).join('/') || '—';
      const tNames = teachers.map((t) => t.name).join(', ') || 'keine Lehrkraft';
      const room = model.roomById.get(p.rooms[gid] ?? '');
      const roomName = room?.name ?? '—';
      const cls = g?.classId ? model.classById.get(g.classId)?.name : (model.groupClasses.get(gid) ?? []).map((c) => model.classById.get(c)?.name).join('/');
      const code = s?.short ?? '?';
      let a = tShort;
      let b = roomName;
      if (perspective === 'teacher') {
        a = cls || g?.name || '';
        b = roomName;
      } else if (perspective === 'room') {
        a = cls || g?.name || '';
        b = tShort;
      }
      const tooltip = `${g?.name ?? gid} · ${s?.name ?? ''}\n${tNames}\nRaum ${roomName}${room?.building ? ` (${room.building})` : ''}`;
      return { code, a, b, color: s?.color ?? '#888', tooltip };
    };
    const first = describe(groups[0]);
    const band = unit.bandId ? model.bandById.get(unit.bandId)?.name : undefined;
    const rows = groups.length > 1 || unit.bandId ? groups.map(describe) : undefined;
    const base: Omit<CellEntry, 'part'> = {
      unitId: unit.id,
      color: first.color,
      code: first.code,
      title: first.a,
      detail: first.b,
      band,
      rows,
      pinned: p.pinned,
      forced: p.forced,
      hard: hardUnits?.has(unit.id),
      tooltip: (band ? `Schiene ${band}\n` : '') + (rows ? rows.map((r) => r.tooltip).join('\n—\n') : first.tooltip) + (p.pinned ? '\n🔒 fixiert' : '') + (p.forced ? '\n⚠ erzwungen' : ''),
    };
    for (let i = 0; i < unit.length; i++) {
      const key = slotKey(p.day, p.period + i);
      const part: CellEntry['part'] = unit.length === 1 ? 'single' : i === 0 ? 'start' : 'end';
      const list = out.get(key) ?? [];
      list.push({ ...base, part });
      out.set(key, list);
    }
  }
  return out;
}
