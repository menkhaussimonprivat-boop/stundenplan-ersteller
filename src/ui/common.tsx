import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';

// ---------- Toasts ----------
interface Toast {
  id: number;
  text: string;
  kind?: 'ok' | 'bad' | 'info';
}
const ToastCtx = createContext<(text: string, kind?: Toast['kind']) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const counter = useRef(0);
  const push = useCallback((text: string, kind: Toast['kind'] = 'info') => {
    const id = ++counter.current;
    setToasts((t) => [...t, { id, text, kind }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === 'bad' ? 6000 : 3500);
  }, []);
  useEffect(() => {
    const onNotice = (e: Event) => {
      const d = (e as CustomEvent<{ msg: string; kind: Toast['kind'] }>).detail;
      push(d.msg, d.kind);
    };
    window.addEventListener('stundenplan:notice', onNotice);
    return () => window.removeEventListener('stundenplan:notice', onNotice);
  }, [push]);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.kind === 'bad' ? 'toast--bad' : t.kind === 'ok' ? 'toast--ok' : ''}`}>
            {t.text}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

// ---------- Modal ----------
export function Modal({ title, onClose, children, footer, wide }: { title: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    ref.current?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} tabIndex={-1} className="modal" role="dialog" aria-modal="true" style={wide ? { width: 'min(1000px, 100%)', outline: 'none' } : { outline: 'none' }} onKeyDown={(e) => e.key === 'Escape' && onClose()}>
        <div className="modal__head">
          <h2>{title}</h2>
          <button className="btn btn--ghost btn--icon" onClick={onClose} aria-label="Schließen">
            <X />
          </button>
        </div>
        <div className="modal__body">{children}</div>
        {footer && <div className="modal__foot">{footer}</div>}
      </div>
    </div>
  );
}

export function ConfirmDialog({ title, text, confirmLabel = 'Ja, fortfahren', danger, onConfirm, onCancel }: { title: string; text: ReactNode; confirmLabel?: string; danger?: boolean; onConfirm: () => void; onCancel: () => void }) {
  return (
    <Modal
      title={title}
      onClose={onCancel}
      footer={
        <>
          <button className="btn" onClick={onCancel}>
            Abbrechen
          </button>
          <button className={`btn ${danger ? 'btn--danger' : 'btn--primary'}`} onClick={onConfirm}>
            {confirmLabel}
          </button>
        </>
      }
    >
      <div>{text}</div>
    </Modal>
  );
}

// ---------- Kleine Bausteine ----------
export function Field({ label, children, inline, hint }: { label: ReactNode; children: ReactNode; inline?: boolean; hint?: ReactNode }) {
  return (
    <div className={`field ${inline ? 'field--inline' : ''}`}>
      <label>{label}</label>
      {children}
      {hint && <span className="tiny muted">{hint}</span>}
    </div>
  );
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void }) {
  return (
    <div className="segmented" role="group">
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Pill({ kind, children, title }: { kind?: 'ok' | 'warn' | 'bad' | 'accent' | 'live'; children: ReactNode; title?: string }) {
  return (
    <span className={`pill ${kind ? `pill--${kind}` : ''}`} title={title}>
      {children}
    </span>
  );
}

export function EmptyState({ title, text, action }: { title: string; text?: ReactNode; action?: ReactNode }) {
  return (
    <div className="panel panel--soft" style={{ padding: 24, textAlign: 'center' }}>
      <h3>{title}</h3>
      {text && <p className="muted" style={{ marginTop: 6 }}>{text}</p>}
      {action && <div style={{ marginTop: 12 }}>{action}</div>}
    </div>
  );
}

export function Stat({ label, value, kind }: { label: string; value: ReactNode; kind?: 'ok' | 'warn' | 'bad' }) {
  return (
    <div className={`stat ${kind ? `stat--${kind}` : ''}`}>
      <div className="stat__value">{value}</div>
      <div className="stat__label">{label}</div>
    </div>
  );
}

/** Text-Eingabe, die erst beim Verlassen/Enter schreibt (kein Re-Render pro Tastendruck). */
export function TextInput({ value, onCommit, className = 'input', ...rest }: { value: string; onCommit: (v: string) => void; className?: string; id?: string; placeholder?: string; type?: string; title?: string; style?: React.CSSProperties; disabled?: boolean; 'aria-label'?: string }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  return (
    <input
      {...rest}
      className={className}
      value={v}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => v !== value && onCommit(v)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        if (e.key === 'Escape') setV(value);
      }}
    />
  );
}

export function NumberInput({ value, onCommit, min, max, step, className = 'input', style, disabled, 'aria-label': ariaLabel }: { value: number; onCommit: (v: number) => void; min?: number; max?: number; step?: number; className?: string; style?: React.CSSProperties; disabled?: boolean; 'aria-label'?: string }) {
  const [v, setV] = useState(String(value));
  useEffect(() => setV(String(value)), [value]);
  const commit = () => {
    const n = Number(v);
    if (!Number.isFinite(n)) return setV(String(value));
    const clamped = Math.min(max ?? Infinity, Math.max(min ?? -Infinity, n));
    if (clamped !== value) onCommit(clamped);
    else setV(String(value));
  };
  return (
    <input
      type="number"
      className={className}
      value={v}
      min={min}
      max={max}
      step={step}
      style={style}
      disabled={disabled}
      aria-label={ariaLabel}
      onChange={(e) => setV(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
    />
  );
}

/** Zahl, die leer bleiben darf: leer = der Platzhalter gilt. */
export function OptionalNumberInput({ value, onCommit, min = 0, max = Infinity, placeholder, style, title, 'aria-label': ariaLabel }: { value: number | undefined; onCommit: (v: number | undefined) => void; min?: number; max?: number; placeholder?: string; style?: React.CSSProperties; title?: string; 'aria-label'?: string }) {
  const text = value === undefined ? '' : String(value);
  const [v, setV] = useState(text);
  useEffect(() => setV(text), [text]);
  const commit = () => {
    const n = v.trim() === '' ? undefined : Math.min(max, Math.max(min, Number(v)));
    if (Number.isNaN(n)) return setV(text);
    if (n !== value) onCommit(n);
    else setV(text);
  };
  return <input type="number" className="input" value={v} min={min} max={max} placeholder={placeholder} style={style} title={title} aria-label={ariaLabel} onChange={(e) => setV(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />;
}

export function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = window.setTimeout(() => setV(value), ms);
    return () => window.clearTimeout(t);
  }, [value, ms]);
  return v;
}

/** In eingebetteten Ansichten (z. B. Vorschau-Frames) sind Downloads gesperrt – dann landet der Inhalt in der Zwischenablage. */
export const isEmbedded = () => typeof window !== 'undefined' && window.self !== window.top;

export function downloadText(filename: string, text: string, mime = 'text/plain') {
  if (isEmbedded()) {
    const notify = (msg: string, kind: 'ok' | 'bad') => window.dispatchEvent(new CustomEvent('stundenplan:notice', { detail: { msg, kind } }));
    navigator.clipboard
      ?.writeText(text)
      .then(() => notify(`Download ist in dieser eingebetteten Ansicht nicht möglich – „${filename}“ wurde stattdessen in die Zwischenablage kopiert.`, 'ok'))
      .catch(() => notify('Download ist in dieser eingebetteten Ansicht nicht möglich. Die lokal installierte App lädt Dateien direkt herunter.', 'bad'));
    return;
  }
  const blob = new Blob([text], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function readFileText(accept: string): Promise<{ name: string; text: string } | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return resolve(null);
      resolve({ name: f.name, text: await f.text() });
    };
    input.click();
  });
}

export function useSortedBy<T>(list: T[], key: (x: T) => string | number): T[] {
  return useMemo(() => [...list].sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0)), [list, key]);
}

/** Natürliche Sortierung für Klassennamen (5a < 10a). */
export function classSort(a: { grade: number; name: string }, b: { grade: number; name: string }) {
  return a.grade - b.grade || a.name.localeCompare(b.name, 'de', { numeric: true });
}
