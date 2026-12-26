import { Component, type ReactNode } from 'react';
import { useStore, demoSchoolWithPlan } from '../store/store';
import { emptySchool } from '../domain/types';

interface State {
  error: Error | null;
}

/**
 * Fängt Render-Fehler ab, damit ein Fehler in einer Ansicht nie die ganze App
 * weiß lässt. Bietet Wege zurück: Ansicht neu laden, Beispielschule laden oder
 * Daten leeren (jeweils ohne die gespeicherte Sicherung zu verlieren, wenn man
 * vorher exportiert hat).
 */
export class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidUpdate(prev: { resetKey?: string }) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null });
  }

  render() {
    if (!this.state.error) return this.props.children;
    const err = this.state.error;
    return (
      <div className="page">
        <div className="panel" style={{ maxWidth: 720 }}>
          <div className="panel__head">
            <h2>Diese Ansicht konnte nicht angezeigt werden</h2>
          </div>
          <div className="panel__body stack stack--lg">
            <p className="muted">Die Daten sind weiterhin gespeichert. Wähle, wie es weitergehen soll:</p>
            <div className="row">
              <button className="btn btn--primary" onClick={() => this.setState({ error: null })}>
                Ansicht erneut laden
              </button>
              <button className="btn" onClick={() => window.location.reload()}>
                Seite neu laden
              </button>
              <button
                className="btn"
                onClick={() => {
                  useStore.getState().replaceData(demoSchoolWithPlan());
                  this.setState({ error: null });
                }}
              >
                Beispielschule laden
              </button>
              <button
                className="btn btn--danger"
                onClick={() => {
                  useStore.getState().replaceData(emptySchool());
                  this.setState({ error: null });
                }}
              >
                Alle Daten leeren
              </button>
            </div>
            <details>
              <summary className="small muted">Technische Details</summary>
              <pre className="small" style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
                {err.message}
                {'\n'}
                {err.stack?.split('\n').slice(0, 6).join('\n')}
              </pre>
            </details>
          </div>
        </div>
      </div>
    );
  }
}
