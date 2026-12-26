import { create } from 'zustand';
import type { Perspective } from './cells';

interface BoardUi {
  perspective: Perspective;
  entityId: string;
  selectedUnitId: string | null;
  rightTab: 'inspector' | 'check';
  backlogClass: string;
  backlogTeacher: string;
  backlogBand: string;
  backlogSearch: string;
  set: (p: Partial<BoardUi>) => void;
}

export const useBoardUi = create<BoardUi>((set) => ({
  perspective: 'class',
  entityId: '',
  selectedUnitId: null,
  rightTab: 'inspector',
  backlogClass: '',
  backlogTeacher: '',
  backlogBand: '',
  backlogSearch: '',
  set: (p) => set(p),
}));
