import { StateCreator } from "zustand";

export type SyncStatus = "idle" | "syncing" | "success" | "error" | "conflict";

export interface SyncSlice {
  // State
  syncStatus: SyncStatus;
  lastSyncedAt: string | null;
  syncError: string | null;
  isGoogleConnected: boolean;
  googleUserEmail: string | null;
  pendingChanges: number;
  syncEnabled: boolean;

  // Actions
  setSyncStatus: (status: SyncStatus) => void;
  setSyncError: (error: string | null) => void;
  setLastSyncedAt: (timestamp: string) => void;
  setGoogleConnected: (connected: boolean, email?: string) => void;
  incrementPendingChanges: () => void;
  resetPendingChanges: () => void;
  setSyncEnabled: (enabled: boolean) => void;
  disconnectGoogle: () => void;
}

export const createSyncSlice: StateCreator<SyncSlice, [], [], SyncSlice> = (set) => ({
  // ── Initial state ──────────────────────────────────────────────────────────
  syncStatus: "idle",
  lastSyncedAt: null,
  syncError: null,
  isGoogleConnected: false,
  googleUserEmail: null,
  pendingChanges: 0,
  syncEnabled: false,

  // ── Actions ────────────────────────────────────────────────────────────────
  setSyncStatus: (status) => set({ syncStatus: status }),
  setSyncError: (error) => set({ syncError: error, syncStatus: error ? "error" : "idle" }),
  setLastSyncedAt: (timestamp) => set({ lastSyncedAt: timestamp, syncStatus: "success", syncError: null }),
  setGoogleConnected: (connected, email) =>
    set({ isGoogleConnected: connected, googleUserEmail: email ?? null, syncEnabled: connected }),
  incrementPendingChanges: () => set((s) => ({ pendingChanges: s.pendingChanges + 1 })),
  resetPendingChanges: () => set({ pendingChanges: 0 }),
  setSyncEnabled: (enabled) => set({ syncEnabled: enabled }),
  disconnectGoogle: () =>
    set({ isGoogleConnected: false, googleUserEmail: null, syncEnabled: false, syncStatus: "idle", pendingChanges: 0 }),
});
