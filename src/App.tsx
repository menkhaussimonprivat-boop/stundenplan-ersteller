import { useEffect, useMemo, useState } from 'react';
import { ListChecks, CalendarRange, Database, Layers, Cpu, FileOutput, Moon, Sun } from 'lucide-react';
import { useStore, type Role } from './store/store';
import { Board } from './ui/board/Board';
import { MasterData } from './ui/master/MasterData';
import { SetupPage } from './ui/setup/SetupPage';
import { DEMO_SCHOOL_NAME, setupSteps, type StepTarget } from './domain/setup';
import { buildModel } from './domain/model';
import { Groups } from './ui/groups/Groups';
import { SolverHub } from './ui/solver/SolverHub';
import { ExportPage } from './ui/export/ExportPage';
import { RoleHome } from './ui/roles/RoleHome';
import { ToastProvider, classSort } from './ui/common';
import { ErrorBoundary } from './ui/ErrorBoundary';

type Page = 'setup' | 'board' | 'master' | 'groups' | 'solver' | 'export';

const NAV: { id: Page; label: string; icon: React.ReactNode }[] = [
  { id: 'setup', label: 'Einrichtung', icon: <ListChecks size={15} /> },
  { id: 'board', label: 'Planung', icon: <CalendarRange size={15} /> },
  { id: 'master', label: 'Stammdaten', icon: <Database size={15} /> },
  { id: 'groups', label: 'Lerngruppen & Schienen', icon: <Layers size={15} /> },
  { id: 'solver', label: 'Solver & Szenarien', icon: <Cpu size={15} /> },
  { id: 'export', label: 'Export & Druck', icon: <FileOutput size={15} /> },
];

function useTheme() {
  const [theme, setTheme] = useState<'light' | 'dark' | 'system'>(() => {
    try {
      return (localStorage.getItem('stundenplan-theme') as 'light' | 'dark') || 'system';
    } catch {
      return 'system';
    }
  });
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'system') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', theme);
    try {
      if (theme === 'system') localStorage.removeItem('stundenplan-theme');
      else localStorage.setItem('stundenplan-theme', theme);
    } catch {
      /* Speicher nicht verfügbar */
    }
  }, [theme]);
  const isDark = theme === 'dark' || (theme === 'system' && typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches);
  return { isDark, toggle: () => setTheme(isDark ? 'light' : 'dark') };
}

export default function App() {
  const role = useStore((s) => s.role);
  const setRole = useStore((s) => s.setRole);
  const data = useStore((s) => s.data);
  const undo = useStore((s) => s.undo);
  const redo = useStore((s) => s.redo);
  const { isDark, toggle } = useTheme();
  const isDemo = data.settings.schoolName === DEMO_SCHOOL_NAME;
  // Start: Einrichtung, solange die Beispielschule geladen oder etwas Nötiges offen ist, sonst die Planung.
  const [page, setPage] = useState<Page>(() => (isDemo || setupSteps(buildModel(data), 0).some((s) => s.phase !== 'calc' && s.state === 'open') ? 'setup' : 'board'));
  const [target, setTarget] = useState<StepTarget | null>(null);
  const open = (t: StepTarget) => {
    setTarget(t);
    setPage(t.page);
  };
  const live = data.scenarios.find((s) => s.id === data.liveScenarioId);
  const active = data.scenarios.find((s) => s.id === data.activeScenarioId);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z') return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo]);

  const teachers = useMemo(() => [...data.teachers].sort((a, b) => a.name.localeCompare(b.name)), [data.teachers]);
  const students = useMemo(() => [...data.students].sort((a, b) => a.lastName.localeCompare(b.lastName) || a.firstName.localeCompare(b.firstName)), [data.students]);
  const classes = useMemo(() => [...data.classes].sort(classSort), [data.classes]);

  const roleValue = role.kind === 'admin' ? 'admin' : role.kind === 'teacher' ? `t:${role.teacherId}` : `s:${role.studentId}`;
  const onRole = (v: string) => {
    if (v === 'admin') setRole({ kind: 'admin' });
    else if (v.startsWith('t:')) setRole({ kind: 'teacher', teacherId: v.slice(2) });
    else setRole({ kind: 'student', studentId: v.slice(2) });
  };

  return (
    <ToastProvider>
      <div className="app">
        <header className="topbar">
          <div className="brand">
            <span className="brand__name">Stundenplan</span>
            <span className="brand__school">{data.settings.schoolName}</span>
            {isDemo && <span className="pill pill--accent" title="Erfundene Schule zum Ausprobieren. Eigene Schule: Einrichtung → Mit eigener Schule beginnen">Beispieldaten</span>}
          </div>
          {role.kind === 'admin' && (
            <nav className="nav" aria-label="Hauptnavigation">
              {NAV.map((n) => (
                <button key={n.id} className="nav__item" aria-current={page === n.id ? 'page' : undefined} onClick={() => { setTarget(null); setPage(n.id); }}>
                  <span className="row" style={{ gap: 6 }}>
                    {n.icon} {n.label}
                  </span>
                </button>
              ))}
            </nav>
          )}
          <div className="topbar__right">
            {role.kind === 'admin' && (
              <span className="small muted nowrap" title="Aktiver Entwurf im Board / freigegebener Plan">
                {active?.name}
                {live ? (
                  <>
                    {' '}
                    · <span className="pill pill--live">live: {live.name}</span>
                  </>
                ) : (
                  <> · <span className="pill">nichts live</span></>
                )}
              </span>
            )}
            <select className="select select--sm" style={{ width: 'auto', maxWidth: 240 }} value={roleValue} onChange={(e) => onRole(e.target.value)} aria-label="Rolle" title="Rollen-Simulation: so sieht die App für diese Person aus">
              <option value="admin">Schulleitung (Planung)</option>
              <optgroup label="Lehrkraft">
                {teachers.map((t) => (
                  <option key={t.id} value={`t:${t.id}`}>
                    {t.name}
                  </option>
                ))}
              </optgroup>
              {students.length > 0 && <optgroup label="Schüler">
                {students.slice(0, 300).map((s) => (
                  <option key={s.id} value={`s:${s.id}`}>
                    {s.lastName}, {s.firstName} ({classes.find((c) => c.id === s.classId)?.name})
                  </option>
                ))}
              </optgroup>}
            </select>
            <button className="btn btn--ghost btn--icon" onClick={toggle} title={isDark ? 'Helles Design' : 'Dunkles Design'} aria-label="Design wechseln">
              {isDark ? <Sun /> : <Moon />}
            </button>
          </div>
        </header>
        <main className="main">
          <ErrorBoundary resetKey={`${page}|${roleValue}|${data.activeScenarioId}`}>
            {role.kind !== 'admin' ? (
              <RoleHome role={role as Exclude<Role, { kind: 'admin' }>} />
            ) : page === 'setup' ? (
              <SetupPage onOpen={open} />
            ) : page === 'board' ? (
              <Board />
            ) : page === 'master' ? (
              <MasterData initial={target?.page === 'master' ? target.tab : undefined} />
            ) : page === 'groups' ? (
              <Groups initial={target?.page === 'groups' ? target.tab : undefined} />
            ) : page === 'solver' ? (
              <SolverHub />
            ) : (
              <ExportPage />
            )}
          </ErrorBoundary>
        </main>
      </div>
    </ToastProvider>
  );
}
