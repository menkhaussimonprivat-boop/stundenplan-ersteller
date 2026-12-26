import { useState } from 'react';
import { TimeGridPage } from './TimeGridPage';
import { SubjectsPage } from './SubjectsPage';
import { TeachersPage } from './TeachersPage';
import { RoomsPage } from './RoomsPage';
import { ClassesPage } from './ClassesPage';
import { StudentsPage } from './StudentsPage';
import { CurriculumPage } from './CurriculumPage';
import { SettingsPage } from './SettingsPage';

const TABS = [
  ['zeitraster', 'Zeitraster'],
  ['faecher', 'Fächer'],
  ['lehrkraefte', 'Lehrkräfte'],
  ['raeume', 'Räume'],
  ['klassen', 'Klassen'],
  ['schueler', 'Schüler'],
  ['stundentafel', 'Stundentafel'],
  ['einstellungen', 'Einstellungen'],
] as const;
type Tab = (typeof TABS)[number][0];

export function MasterData({ initial }: { initial?: Tab }) {
  const [tab, setTab] = useState<Tab>(initial ?? 'zeitraster');
  return (
    <div className="page">
      <div className="page__head">
        <div>
          <h1>Stammdaten & Ressourcen</h1>
          <p>Zeitraster, Fächer, Lehrkräfte mit Deputat und Verfügbarkeit, Räume, Klassen, Schüler und die Stundentafel je Jahrgang.</p>
        </div>
      </div>
      <nav className="subnav" aria-label="Stammdaten">
        {TABS.map(([id, label]) => (
          <button key={id} className="subnav__item" aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </nav>
      {tab === 'zeitraster' && <TimeGridPage />}
      {tab === 'faecher' && <SubjectsPage />}
      {tab === 'lehrkraefte' && <TeachersPage />}
      {tab === 'raeume' && <RoomsPage />}
      {tab === 'klassen' && <ClassesPage />}
      {tab === 'schueler' && <StudentsPage />}
      {tab === 'stundentafel' && <CurriculumPage />}
      {tab === 'einstellungen' && <SettingsPage />}
    </div>
  );
}
