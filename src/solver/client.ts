// Haupt-Thread-Seite des Solvers: startet den Worker, streamt Fortschritt, kann abbrechen.
import SolverWorker from './worker?worker&inline';
import type { SolverOptions, SolverProgress, SolverResult } from './solver';
import type { Placement, SchoolData } from '../domain/types';

export class SolverClient {
  private worker: Worker | null = null;

  get running() {
    return this.worker !== null;
  }

  start(data: SchoolData, placements: Placement[], options: SolverOptions, onProgress: (p: SolverProgress) => void): Promise<SolverResult> {
    this.stop();
    const worker = new SolverWorker();
    this.worker = worker;
    return new Promise((resolve, reject) => {
      worker.onmessage = (e: MessageEvent) => {
        const msg = e.data;
        if (msg.type === 'progress') onProgress(msg.progress);
        else if (msg.type === 'done') {
          this.cleanup(worker);
          resolve(msg.result);
        } else if (msg.type === 'error') {
          this.cleanup(worker);
          reject(new Error(msg.message));
        }
      };
      worker.onerror = (ev) => {
        this.cleanup(worker);
        reject(new Error(ev.message || 'Solver-Worker-Fehler'));
      };
      // Strukturierte Kopie; Maps o. Ä. gibt es in SchoolData nicht
      worker.postMessage({ type: 'start', data, placements, options });
    });
  }

  /** Bittet den Worker, mit der bisher besten Lösung zu enden. */
  requestStop() {
    this.worker?.postMessage({ type: 'stop' });
  }

  stop() {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
  }

  private cleanup(worker: Worker) {
    if (this.worker === worker) this.worker = null;
    worker.terminate();
  }
}
