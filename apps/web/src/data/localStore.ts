import type { VyoraLocalStoreState } from '../domain/models';
import { createSeededBiharMaizeState } from './seedBiharMaize';
import { parseVyoraStore } from '../types/storeSchema';

export const VYORA_STORAGE_KEY = 'vyora.bihar_maize.v1';

export type BoundaryParser<T> = (raw: unknown) => T | null;

/**
 * Production boundary parser used whenever no parser is supplied by a caller.
 */
export const defaultValidateStoreState: BoundaryParser<VyoraLocalStoreState> =
  parseVyoraStore;

export function loadVyoraStore(
  parser: BoundaryParser<VyoraLocalStoreState> = defaultValidateStoreState,
): { state: VyoraLocalStoreState; storageWarning: string | null } {
  if (typeof window === 'undefined') {
    return {
      state: createSeededBiharMaizeState(),
      storageWarning: 'Browser localStorage unavailable; using temporary in-memory sample data.',
    };
  }

  try {
    const rawText = window.localStorage.getItem(VYORA_STORAGE_KEY);
    if (!rawText) {
      const seeded = createSeededBiharMaizeState();
      window.localStorage.setItem(VYORA_STORAGE_KEY, JSON.stringify(seeded));
      return { state: seeded, storageWarning: null };
    }

    const parsedJson: unknown = JSON.parse(rawText);
    const validated = parser(parsedJson);
    if (!validated) {
      const seeded = createSeededBiharMaizeState();
      return {
        state: seeded,
        storageWarning:
          'Saved local record failed boundary validation; loaded clean sample demo without overwriting storage.',
      };
    }
    return { state: validated, storageWarning: null };
  } catch {
    return {
      state: createSeededBiharMaizeState(),
      storageWarning: 'Could not read browser localStorage; loaded sample demo in memory.',
    };
  }
}

export function saveVyoraStore(state: VyoraLocalStoreState): string | null {
  const validated = parseVyoraStore(state);
  if (!validated) {
    return 'Could not save: local record failed boundary validation.';
  }
  if (typeof window === 'undefined') {
    return 'Browser localStorage unavailable; changes exist in memory for this session only.';
  }
  try {
    window.localStorage.setItem(VYORA_STORAGE_KEY, JSON.stringify(validated));
    return null;
  } catch {
    return 'Unable to persist to localStorage (storage full or blocked).';
  }
}

export function resetVyoraStoreToSample(): {
  state: VyoraLocalStoreState;
  storageWarning: string | null;
} {
  const state = createSeededBiharMaizeState();
  return { state, storageWarning: saveVyoraStore(state) };
}

export function generateLocalId(prefix: string): string {
  const randomPart = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${randomPart}`;
}
