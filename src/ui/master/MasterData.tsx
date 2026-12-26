import { useState } from 'react';
import { TimeGridPage } from './TimeGridPage';
import { SubjectsPage } from './SubjectsPage';
import { TeachersPage } from './TeachersPage';
import { RoomsPage } from './RoomsPage';
import { ClassesPage } from './ClassesPage';
import { StudentsPage } from './StudentsPage';
import { CurriculumPage } from './CurriculumPage';
import { ElectivesPage } from './ElectivesPage';
import { SettingsPage } from './SettingsPage';

const TABS = [
  ['zeitraster', '1 Zeitraster'],
  ['faecher', '2 Fächer'],
  ['lehrkraefte', '3 Lehrkräfte'],
  ['raeume', '4 Räume'],
  ['klassen', '5 Klassen'],
  ['schueler', '6 Schüler'],
  ['stundentafel', '7 Stundentafel'],
  ['wahlfaecher', '8 Wahlfächer'],
  ['einstellungen', 'Einstellungen'],
] as const;
export type MasterTab = (typeof TABS)[number][0];

export function MasterData({ initial }: { initial?: MasterTab }) {
  const [tab, setTab] = useState<MasterTab>(initial ?? 'zeitraster');
  return (
    <div className="page">
      <div className="page__head">
        <div>
          <h1>Stammdaten & Ressourcen</h1>
          <p>Alles, was nur deine Schule weiß. Weiße Felder füllst du aus, graue Spalten mit dem Rechner-Symbol berechnet die App.</p>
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
      {tab === 'wahlfaecher' && <ElectivesPage />}
      {tab === 'einstellungen' && <SettingsPage />}
    </div>
  );
}
