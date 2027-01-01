import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { createKV } from '../utils/storage';
import { PendingLogEntry } from '../types';

const kv = createKV('offline-queue');

const mmkvStorage = {
  getItem: (name: string) => kv.getString(name) ?? null,
  setItem: (name: string, value: string) => kv.set(name, value),
  removeItem: (name: string) => kv.delete(name),
};

interface OfflineQueueState {
  queue: PendingLogEntry[];
  pendingDeletes: string[];
  enqueue: (entry: PendingLogEntry) => void;
  remove: (id: string) => void;
  peek: () => PendingLogEntry[];
  enqueueDeletion: (id: string) => void;
  removeDeletion: (id: string) => void;
}

export const useOfflineQueue = create<OfflineQueueState>()(
  persist(
    (set, get) => ({
      queue: [],
      pendingDeletes: [],
      enqueue: (entry) => set((state) => ({ queue: [...state.queue, entry] })),
      remove: (id) => set((state) => ({ queue: state.queue.filter((e) => e.id !== id) })),
      peek: () => get().queue,
      enqueueDeletion: (id) => set((state) => ({ pendingDeletes: [...state.pendingDeletes, id] })),
      removeDeletion: (id) =>
        set((state) => ({ pendingDeletes: state.pendingDeletes.filter((d) => d !== id) })),
    }),
    {
      name: 'offline-queue',
      storage: createJSONStorage(() => mmkvStorage),
    }
  )
);
