import type { ReactNode } from 'react';
import { Calculator, Pencil, Wand2 } from 'lucide-react';

/** Herkunft eines Werts: selbst eingetragen, von der App vorgeschlagen (änderbar) oder berechnet. */
export type Kind = 'input' | 'auto' | 'calc';

const KINDS: Record<Kind, { label: string; icon: ReactNode }> = {
  input: { label: 'Du trägst ein', icon: <Pencil /> },
  auto: { label: 'Vorschlag, änderbar', icon: <Wand2 /> },
  calc: { label: 'Berechnet', icon: <Calculator /> },
};

export function KindTag({ kind, children }: { kind: Kind; children?: ReactNode }) {
  return (
    <span className={`kind kind--${kind}`}>
      {KINDS[kind].icon} {children ?? KINDS[kind].label}
    </span>
  );
}

/** Kopfzeile einer Seite: was hier einzutragen ist und was daraus entsteht. */
export function InputGuide({ items }: { items: Partial<Record<Kind, ReactNode>> }) {
  return (
    <div className="guide">
      {(['input', 'auto', 'calc'] as const).map((k) =>
        items[k] ? (
          <div key={k} className="guide__row">
            <KindTag kind={k} />
            <span>{items[k]}</span>
          </div>
        ) : null,
      )}
    </div>
  );
}

/** Spaltenkopf für berechnete Werte (die Zellen dazu tragen die Klasse „calc“). */
export function CalcTh({ children, num, title, colSpan }: { children: ReactNode; num?: boolean; title?: string; colSpan?: number }) {
  return (
    <th className={`calc ${num ? 'num' : ''}`} title={title ?? 'Wird berechnet, keine Eingabe nötig'} colSpan={colSpan}>
      <Calculator className="calc__icon" aria-label="berechnet" /> {children}
    </th>
  );
}
