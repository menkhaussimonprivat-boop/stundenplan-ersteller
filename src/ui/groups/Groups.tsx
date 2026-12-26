import { useState } from 'react';
import { GroupsPage } from './GroupsPage';
import { SubgroupsPage } from './SubgroupsPage';
import { BandsPage } from './BandsPage';

const TABS = [
  ['gruppen', 'Lerngruppen'],
  ['teilgruppen', 'Teilgruppen zuweisen'],
  ['schienen', 'Schienen'],
] as const;
export type GroupsTab = (typeof TABS)[number][0];

export function Groups({ initial }: { initial?: GroupsTab }) {
  const [tab, setTab] = useState<GroupsTab>(initial ?? 'gruppen');
  return (
    <div className="page">
      <div className="page__head">
        <div>
          <h1>Lerngruppen, Teilgruppen & Schienen</h1>
          <p>Die Lerngruppe ist die konkrete Kombination aus Fach, Schülern, Lehrkraft und Wochenstunden – entweder eine ganze Stammklasse oder eine klassenübergreifende Teilmenge.</p>
        </div>
      </div>
      <nav className="subnav" aria-label="Kurssystem">
        {TABS.map(([id, label]) => (
          <button key={id} className="subnav__item" aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </nav>
      {tab === 'gruppen' && <GroupsPage />}
      {tab === 'teilgruppen' && <SubgroupsPage />}
      {tab === 'schienen' && <BandsPage />}
    </div>
  );
}
