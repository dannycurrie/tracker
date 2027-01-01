/**
 * Announces changes to log entries, so other features can react without the
 * logging services depending on them.
 */
export type EntryChange =
  | { type: 'logged'; metricId: string; loggedAt: string }
  | { type: 'deleted'; metricId: string }
  | { type: 'synced' }; // the offline queue finished uploading

type Listener = (change: EntryChange) => void;

const listeners = new Set<Listener>();

export function onEntryChange(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function announceEntryChange(change: EntryChange): void {
  listeners.forEach((listener) => listener(change));
}
