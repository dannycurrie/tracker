import { createKV } from '../utils/storage';
import { NudgeState } from './types';

const kv = createKV('pulse-check');
const STATE_KEY = 'state';

export function loadNudgeState(): NudgeState {
  const raw = kv.getString(STATE_KEY);
  const empty: NudgeState = { nudges: [], followUps: [], silences: {} };
  return raw ? { ...empty, ...(JSON.parse(raw) as Partial<NudgeState>) } : empty;
}

export function saveNudgeState(state: NudgeState): void {
  kv.set(STATE_KEY, JSON.stringify(state));
}
