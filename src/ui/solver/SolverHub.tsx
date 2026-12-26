import { useState } from 'react';
import { SolverPage } from './SolverPage';
import { ScenariosPage } from './ScenariosPage';

export function SolverHub() {
  const [tab, setTab] = useState<'solver' | 'szenarien'>('solver');
  return (
    <div className="page">
      <div className="page__head">
        <div>
          <h1>Solver & Szenarien</h1>
          <p>Unverteilte Stunden automatisch platzieren, mehrere Entwürfe vergleichen und den fertigen Plan freigeben.</p>
        </div>
      </div>
      <nav className="subnav" aria-label="Solver">
        <button className="subnav__item" aria-current={tab === 'solver' ? 'page' : undefined} onClick={() => setTab('solver')}>
          Automatische Berechnung
        </button>
        <button className="subnav__item" aria-current={tab === 'szenarien' ? 'page' : undefined} onClick={() => setTab('szenarien')}>
          Szenarien & Freigabe
        </button>
      </nav>
      {tab === 'solver' ? <SolverPage /> : <ScenariosPage />}
    </div>
  );
}
