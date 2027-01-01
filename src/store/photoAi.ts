import { useEffect } from 'react';
import { create } from 'zustand';

import { checkKey, deletePhotoKey, readPhotoKey, savePhotoKey } from '@/services/photoKey';

interface PhotoAiState {
  /** off: no key yet, so nothing is ever sent. */
  status: 'loading' | 'off' | 'on';
  /** The model in use. The key itself stays in the phone's key store. */
  model: string | null;
  /**
   * A photo taken while Android had closed Taal. It is handed over here and not in the screen's
   * address, because other apps can open addresses and must never choose what gets sent.
   */
  waiting: string | null;
  load: () => Promise<void>;
  /** Checks the key with OpenRouter, then keeps it. Without one, the saved key gets the new model. */
  save: (key: string | null, model: string) => Promise<void>;
  remove: () => Promise<void>;
}

/** The one thing in Taal that can send something about your food away, and only after you set it up. */
export const usePhotoAi = create<PhotoAiState>()((set) => ({
  status: 'loading',
  model: null,
  waiting: null,

  load: async () => {
    try {
      const saved = await readPhotoKey();
      set(saved ? { status: 'on', model: saved.model } : { status: 'off', model: null });
    } catch (error) {
      console.warn('Could not read the photo key', error);
      set({ status: 'off', model: null });
    }
  },

  save: async (key, model) => {
    const next = key ?? (await readPhotoKey())?.key;
    if (next === undefined) throw new Error('There is no key to keep');
    if (key !== null) await checkKey(key);
    await savePhotoKey({ key: next, model });
    set({ status: 'on', model });
  },

  remove: async () => {
    await deletePhotoKey();
    set({ status: 'off', model: null });
  },
}));

export function usePhotoAiStatus(): PhotoAiState['status'] {
  const status = usePhotoAi((state) => state.status);
  const load = usePhotoAi((state) => state.load);
  useEffect(() => {
    if (status === 'loading') void load();
  }, [status, load]);
  return status;
}
