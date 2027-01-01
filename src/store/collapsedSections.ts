import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { MetricTimeframe } from '../types';
import { createKV } from '../utils/storage';

interface CollapsedSectionsState {
  /** Sections of the metrics screen that are closed. All are open until the user closes one. */
  collapsed: Partial<Record<MetricTimeframe, boolean>>;
  toggle: (section: MetricTimeframe) => void;
  open: (section: MetricTimeframe) => void;
}

const kv = createKV('collapsed-sections');

const mmkvStorage = {
  getItem: (name: string) => kv.getString(name) ?? null,
  setItem: (name: string, value: string) => kv.set(name, value),
  removeItem: (name: string) => kv.delete(name),
};

export const useCollapsedSections = create<CollapsedSectionsState>()(
  persist(
    (set) => ({
      collapsed: {},
      toggle: (section) =>
        set(({ collapsed }) => ({ collapsed: { ...collapsed, [section]: !collapsed[section] } })),
      open: (section) => set(({ collapsed }) => ({ collapsed: { ...collapsed, [section]: false } })),
    }),
    { name: 'collapsed-sections', storage: createJSONStorage(() => mmkvStorage) }
  )
);
