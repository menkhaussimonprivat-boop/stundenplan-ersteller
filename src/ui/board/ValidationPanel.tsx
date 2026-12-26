import { useMemo, useState } from 'react';
import type { PlanModel } from '../../domain/model';
import { ruleName, type PlanReport, type Violation } from '../../domain/validate';
import { dataIssues } from '../../domain/checks';
import { useBoardUi } from './boardStore';

export function ValidationPanel({ model, report }: { model: PlanModel; report: PlanReport }) {
  const ui = useBoardUi();
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const issues = useMemo(() => dataIssues(model), [model]);
  const groups = useMemo(() => {
    const m = new Map<string, Violation[]>();
    for (const v of report.violations) m.set(v.rule, [...(m.get(v.rule) ?? []), v]);
    return [...m.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1));
  }, [report]);

  const jump = (v: Violation) => {
    if (v.teacherId) ui.set({ perspective: 'teacher', entityId: v.teacherId, selectedUnitId: v.unitIds[0] ?? null });
    else if (v.roomId) ui.set({ perspective: 'room', entityId: v.roomId, selectedUnitId: v.unitIds[0] ?? null });
    else if (v.classId) ui.set({ perspective: 'class', entityId: v.classId, selectedUnitId: v.unitIds[0] ?? null });
    else if (v.unitIds[0]) {
      const cls = model.unitClasses.get(v.unitIds[0])?.[0];
      ui.set({ perspective: 'class', entityId: cls ?? ui.entityId, selectedUnitId: v.unitIds[0] });
    }
  };

  return (
    <div className="aside__body">
      <div className="row" style={{ gap: 14 }}>
        <div className={`stat ${report.hard ? 'stat--bad' : 'stat--ok'}`}>
          <div className="stat__value">{report.hard}</div>
          <div className="stat__label">harte Verstöße</div>
        </div>
        <div className="stat stat--warn">
          <div className="stat__value">{report.soft}</div>
          <div className="stat__label">Strafpunkte</div>
        </div>
        <div className="stat">
          <div className="stat__value">{report.unplaced}</div>
          <div className="stat__label">unverteilt</div>
        </div>
      </div>
      {report.hard === 0 && report.unplaced === 0 && <div className="callout callout--ok small">Der Entwurf verletzt keine harte Regel und ist vollständig – er kann freigegeben werden.</div>}
      {groups.map(([rule, list]) => (
        <div key={rule} className="aside__section">
          <button className="btn btn--ghost btn--sm" style={{ width: '100%', justifyContent: 'space-between' }} onClick={() => setOpen((o) => ({ ...o, [rule]: !o[rule] }))} aria-expanded={!!open[rule]}>
            <span>
              <span className={`viol__rule ${list[0].level === 'hard' ? 'viol--hard' : 'viol--soft'}`} style={{ color: list[0].level === 'hard' ? 'var(--bad)' : 'var(--warn)' }}>
                {rule}
              </span>{' '}
              {ruleName(rule)}
            </span>
            <span className="pill">{list.length}</span>
          </button>
          {open[rule] && (
            <div className="stack" style={{ gap: 2, marginTop: 4 }}>
              {list.slice(0, 60).map((v, i) => (
                <div key={i} className={`viol viol--${v.level}`} onClick={() => jump(v)} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && jump(v)}>
                  <span className="viol__rule">{v.level === 'hard' ? 'hart' : `+${v.weight}`}</span>
                  <span>{v.text}</span>
                </div>
              ))}
              {list.length > 60 && <div className="tiny muted">… und {list.length - 60} weitere</div>}
            </div>
          )}
        </div>
      ))}
      {issues.length > 0 && (
        <div className="aside__section">
          <div className="aside__title">Stammdaten</div>
          <div className="stack" style={{ gap: 2 }}>
            {issues.slice(0, 40).map((i, k) => (
              <div key={k} className={`viol ${i.level === 'error' ? 'viol--hard' : 'viol--soft'}`} style={{ cursor: 'default' }}>
                <span className="viol__rule">{i.area}</span>
                <span>{i.text}</span>
              </div>
            ))}
            {issues.length > 40 && <div className="tiny muted">… und {issues.length - 40} weitere</div>}
          </div>
        </div>
      )}
    </div>
  );
}
