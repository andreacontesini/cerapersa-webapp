import { create } from "zustand";

interface ConnectionState {
  /** WooCommerce ha risposto all'ultima sincronizzazione (null = non ancora verificato) */
  wooOk: boolean | null;
  lastSyncAt: number | null;
  setSync: (ok: boolean) => void;
}

export const useConnection = create<ConnectionState>()((set) => ({
  wooOk: null,
  lastSyncAt: null,
  setSync: (ok) => set(ok ? { wooOk: true, lastSyncAt: Date.now() } : { wooOk: false }),
}));
