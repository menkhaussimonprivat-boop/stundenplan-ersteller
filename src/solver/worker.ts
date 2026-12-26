// Web Worker: führt den Solver aus, ohne den Haupt-Thread zu blockieren.
import { solve, type SolverOptions } from './solver';
import type { Placement, SchoolData } from '../domain/types';

export type WorkerIn =
  | { type: 'start'; data: SchoolData; placements: Placement[]; options: SolverOptions }
  | { type: 'stop' };

let stopRequested = false;

self.onmessage = async (e: MessageEvent<WorkerIn>) => {
  const msg = e.data;
  if (msg.type === 'stop') {
    stopRequested = true;
    return;
  }
  if (msg.type === 'start') {
    stopRequested = false;
    try {
      const result = await solve(msg.data, msg.placements, msg.options, {
        onProgress: (progress) => self.postMessage({ type: 'progress', progress }),
        shouldStop: () => stopRequested,
        yieldFn: () => new Promise<void>((r) => setTimeout(r, 0)),
      });
      self.postMessage({ type: 'done', result });
    } catch (err) {
      self.postMessage({ type: 'error', message: err instanceof Error ? err.message : String(err) });
    }
  }
};
