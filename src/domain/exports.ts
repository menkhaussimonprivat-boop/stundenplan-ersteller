// Schnittstellen: CSV (Schüler/Lehrer), iCal-Feeds, Untis-GPU001-ähnlicher Unterrichtsexport.

import type { ID, Placement, SchoolData, Student, Teacher } from './types';
import { DAY_SHORT } from './types';
import type { PlanModel } from './model';
import { relevantGroups, type Perspective } from './perspective';

// ---------- CSV ----------
export function parseCsv(text: string): string[][] {
  const sep = text.split('\n')[0]?.includes(';') ? ';' : text.split('\n')[0]?.includes('\t') ? '\t' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let cur = '';
  let inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) {
      if (c === '"' && text[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (c === '"') inQ = false;
      else cur += c;
    } else if (c === '"') inQ = true;
    else if (c === sep) {
      row.push(cur);
      cur = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cur);
      cur = '';
      if (row.some((x) => x.trim() !== '')) rows.push(row);
      row = [];
    } else cur += c;
  }
  row.push(cur);
  if (row.some((x) => x.trim() !== '')) rows.push(row);
  return rows.map((r) => r.map((x) => x.trim()));
}

export function toCsv(rows: (string | number)[][]): string {
  const esc = (v: string | number) => {
    const s = String(v ?? '');
    return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return '\uFEFF' + rows.map((r) => r.map(esc).join(';')).join('\r\n');
}

export function studentsToCsv(data: SchoolData): string {
  const attrs = data.attributeDefs.map((a) => a.key);
  const classById = new Map(data.classes.map((c) => [c.id, c]));
  const rows: (string | number)[][] = [['Nachname', 'Vorname', 'Klasse', ...attrs]];
  for (const s of data.students) rows.push([s.lastName, s.firstName, classById.get(s.classId)?.name ?? '', ...attrs.map((a) => s.attributes[a] ?? '')]);
  return toCsv(rows);
}

/** Spalten: Nachname;Vorname;Klasse;<Attribute…>. Unbekannte Klassen werden angelegt. */
export function studentsFromCsv(data: SchoolData, text: string, mkId: (p: string) => string): { students: Student[]; newClasses: { id: ID; name: string; grade: number }[]; errors: string[] } {
  const rows = parseCsv(text);
  const errors: string[] = [];
  if (rows.length < 2) return { students: [], newClasses: [], errors: ['Keine Datenzeilen gefunden.'] };
  const head = rows[0].map((h) => h.toLowerCase());
  const col = (names: string[]) => head.findIndex((h) => names.includes(h));
  const iLast = col(['nachname', 'name', 'familienname', 'lastname']);
  const iFirst = col(['vorname', 'firstname']);
  const iClass = col(['klasse', 'class', 'stammklasse']);
  if (iLast < 0 || iClass < 0) return { students: [], newClasses: [], errors: ['Spalten „Nachname“ und „Klasse“ werden benötigt.'] };
  const classes = new Map(data.classes.map((c) => [c.name.toLowerCase(), c]));
  const newClasses: { id: ID; name: string; grade: number }[] = [];
  const students: Student[] = [];
  const attrCols = data.attributeDefs.map((a) => ({ key: a.key, idx: head.findIndex((h) => h === a.key.toLowerCase() || h === a.label.toLowerCase()) }));
  rows.slice(1).forEach((r, n) => {
    const className = r[iClass];
    if (!className) return errors.push(`Zeile ${n + 2}: keine Klasse`);
    let cls = classes.get(className.toLowerCase()) ?? newClasses.find((c) => c.name.toLowerCase() === className.toLowerCase());
    if (!cls) {
      const grade = parseInt(className, 10) || 0;
      cls = { id: mkId('c'), name: className, grade };
      newClasses.push(cls);
    }
    const attributes: Record<string, string> = {};
    for (const a of attrCols) if (a.idx >= 0 && r[a.idx]) attributes[a.key] = r[a.idx];
    students.push({ id: mkId('s'), lastName: r[iLast] ?? '', firstName: iFirst >= 0 ? (r[iFirst] ?? '') : '', classId: cls.id, attributes });
  });
  return { students, newClasses, errors };
}

export function teachersToCsv(data: SchoolData): string {
  const subjectById = new Map(data.subjects.map((s) => [s.id, s]));
  const rows: (string | number)[][] = [['Kürzel', 'Name', 'Deputat', 'Fächer']];
  for (const t of data.teachers) rows.push([t.short, t.name, t.deputat, t.subjectIds.map((s) => subjectById.get(s)?.short ?? s).join(',')]);
  return toCsv(rows);
}

export function teachersFromCsv(data: SchoolData, text: string, mkId: (p: string) => string): { teachers: Teacher[]; errors: string[] } {
  const rows = parseCsv(text);
  const errors: string[] = [];
  if (rows.length < 2) return { teachers: [], errors: ['Keine Datenzeilen gefunden.'] };
  const head = rows[0].map((h) => h.toLowerCase());
  const iShort = head.findIndex((h) => ['kürzel', 'kuerzel', 'short', 'code'].includes(h));
  const iName = head.findIndex((h) => ['name', 'nachname'].includes(h));
  const iDep = head.findIndex((h) => ['deputat', 'stunden', 'wochenstunden'].includes(h));
  const iSub = head.findIndex((h) => ['fächer', 'faecher', 'fach', 'subjects'].includes(h));
  if (iName < 0) return { teachers: [], errors: ['Spalte „Name“ wird benötigt.'] };
  const byShort = new Map(data.subjects.map((s) => [s.short.toLowerCase(), s.id]));
  const byName = new Map(data.subjects.map((s) => [s.name.toLowerCase(), s.id]));
  const teachers: Teacher[] = rows.slice(1).map((r) => {
    const subjectIds = iSub >= 0 ? r[iSub].split(/[,\/|]/).map((x) => x.trim().toLowerCase()).filter(Boolean).map((x) => byShort.get(x) ?? byName.get(x)).filter((x): x is string => !!x) : [];
    const name = r[iName];
    return { id: mkId('t'), name, short: iShort >= 0 && r[iShort] ? r[iShort] : name.slice(0, 3).toUpperCase(), deputat: iDep >= 0 ? Number(r[iDep]) || data.settings.fullTimeDeputat : data.settings.fullTimeDeputat, subjectIds, availability: {} };
  });
  return { teachers, errors };
}

// ---------- iCal ----------
function icsDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}T${p(d.getHours())}${p(d.getMinutes())}00`;
}
function icsEsc(s: string) {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

/** Wöchentlich wiederkehrende Termine für eine Perspektive (Lehrkraft, Klasse, Schüler, Raum). */
export function buildIcs(model: PlanModel, placements: Placement[], perspective: Perspective, entityId: ID, calName: string): string {
  const { yearStart, yearEnd } = model.data.settings;
  const start = new Date(yearStart + 'T00:00:00');
  const end = new Date(yearEnd + 'T23:59:59');
  // erster Wochentag (Montag) ab Schuljahresbeginn
  const monday = new Date(start);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const until = `${end.getFullYear()}${String(end.getMonth() + 1).padStart(2, '0')}${String(end.getDate()).padStart(2, '0')}T235959`;
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Stundenplan Schulleitung//DE', 'CALSCALE:GREGORIAN', `X-WR-CALNAME:${icsEsc(calName)}`];
  const ruleDays = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
  for (const p of placements) {
    const unit = model.unitById.get(p.unitId);
    if (!unit) continue;
    const groups = relevantGroups(model, p, perspective, entityId);
    if (!groups.length) continue;
    const first = model.data.grid.periods.find((x) => x.index === p.period);
    const last = model.data.grid.periods.find((x) => x.index === p.period + unit.length - 1);
    if (!first || !last) continue;
    const day = new Date(monday);
    day.setDate(monday.getDate() + p.day);
    if (day < start) day.setDate(day.getDate() + 7);
    const [sh, sm] = first.start.split(':').map(Number);
    const [eh, em] = last.end.split(':').map(Number);
    const ds = new Date(day.getFullYear(), day.getMonth(), day.getDate(), sh, sm);
    const de = new Date(day.getFullYear(), day.getMonth(), day.getDate(), eh, em);
    for (const gid of groups) {
      const g = model.groupById.get(gid);
      const s = g ? model.subjectById.get(g.subjectId) : undefined;
      const room = model.roomById.get(p.rooms[gid] ?? '');
      const teachers = (g?.teacherIds ?? []).map((t) => model.teacherById.get(t)?.name).filter(Boolean).join(', ');
      const summary = perspective === 'teacher' ? `${s?.short ?? ''} ${g?.name ?? ''}` : `${s?.name ?? ''} (${g?.name ?? ''})`;
      lines.push(
        'BEGIN:VEVENT',
        `UID:${p.unitId}-${gid}-${entityId}@stundenplan`,
        `DTSTAMP:${icsDate(new Date())}`,
        `DTSTART:${icsDate(ds)}`,
        `DTEND:${icsDate(de)}`,
        `RRULE:FREQ=WEEKLY;BYDAY=${ruleDays[p.day]};UNTIL=${until}`,
        `SUMMARY:${icsEsc(summary.trim())}`,
        `LOCATION:${icsEsc(room ? `${room.name}${room.building ? `, ${room.building}` : ''}` : '')}`,
        `DESCRIPTION:${icsEsc(`${teachers ? `Lehrkraft: ${teachers}\n` : ''}${p.period}. Stunde${unit.length > 1 ? ` bis ${p.period + unit.length - 1}. Stunde` : ''}`)}`,
        'END:VEVENT',
      );
    }
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

// ---------- Untis GPU001 (Unterricht) ----------
/**
 * Exportiert die Unterrichtsverteilung im Spaltenlayout von GPU001.TXT
 * (U-Nr, Wochenstunden, Wst Klasse, Wst Lehrer, Klasse, Lehrer, Fach, Fachraum, Stammraum, …).
 * Felder, die hier keine Entsprechung haben, bleiben leer.
 */
export function buildGpu001(model: PlanModel): string {
  const lines: string[] = [];
  let n = 1;
  for (const g of model.data.groups) {
    const s = model.subjectById.get(g.subjectId);
    const cls = g.classId ? model.classById.get(g.classId) : undefined;
    const classes = cls ? cls.name : (model.groupClasses.get(g.id) ?? []).map((c) => model.classById.get(c)?.name ?? '').join(',');
    const teacher = model.teacherById.get(g.teacherIds[0] ?? '');
    const room = g.preferredRoomId ? model.roomById.get(g.preferredRoomId) : undefined;
    const home = cls?.roomId ? model.roomById.get(cls.roomId) : undefined;
    const q = (v: string | number | undefined) => `"${String(v ?? '').replace(/"/g, '')}"`;
    lines.push([n++, g.weeklyHours, g.weeklyHours, g.weeklyHours, q(classes), q(teacher?.short), q(s?.short), q(room?.name), q(home?.name), '', '', '', '', '', '', q(g.bandId ? model.bandById.get(g.bandId)?.name : '')].join(','));
  }
  return lines.join('\r\n');
}

// ---------- Untis GPU001-Stundenplan (GPU002-ähnlich, Platzierungen) ----------
export function buildScheduleCsv(model: PlanModel, placements: Placement[]): string {
  const rows: (string | number)[][] = [['Tag', 'Stunde', 'Klasse(n)', 'Lerngruppe', 'Fach', 'Lehrkraft', 'Raum', 'Schiene', 'fixiert']];
  const sorted = [...placements].sort((a, b) => a.day - b.day || a.period - b.period);
  for (const p of sorted) {
    const unit = model.unitById.get(p.unitId);
    if (!unit) continue;
    for (let i = 0; i < unit.length; i++) {
      for (const gid of unit.groupIds) {
        const g = model.groupById.get(gid);
        const s = g ? model.subjectById.get(g.subjectId) : undefined;
        rows.push([
          DAY_SHORT[p.day],
          p.period + i,
          (model.groupClasses.get(gid) ?? []).map((c) => model.classById.get(c)?.name ?? '').join(','),
          g?.name ?? gid,
          s?.short ?? '',
          (g?.teacherIds ?? []).map((t) => model.teacherById.get(t)?.short ?? '').join('/'),
          model.roomById.get(p.rooms[gid] ?? '')?.name ?? '',
          unit.bandId ? (model.bandById.get(unit.bandId)?.name ?? '') : '',
          p.pinned ? 'ja' : '',
        ]);
      }
    }
  }
  return toCsv(rows);
}
