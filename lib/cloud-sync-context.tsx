/**
 * CloudSyncContext
 *
 * Provides:
 *   - Google Drive connection management (connect / disconnect)
 *   - Manual and automatic sync (upload / download)
 *   - Sync status UI state (isSyncing, lastSynced, error)
 *   - Conflict resolution modal trigger
 */

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { SecureStorage } from "./secure-storage";
import { AppState, type AppStateStatus } from "react-native";
import {
  signInWithGoogle,
  signOutFromGoogle,
  getStoredGoogleUser,
  isGoogleConnected,
  type GoogleUser,
} from "./google-auth";
import {
  saveToGoogleDrive,
  loadFromGoogleDrive,
  getCloudBackupInfo,
  type SyncMetadata,
} from "./google-drive";

// ─── Storage keys ─────────────────────────────────────────────────────────────

const KEY_LAST_SYNCED  = "@financeflow_cloud_last_synced";
const KEY_AUTO_SYNC    = "@financeflow_cloud_auto_sync";
const KEY_SYNC_META    = "@financeflow_cloud_sync_meta";

// ─── Types ────────────────────────────────────────────────────────────────────

export type SyncStatus = "idle" | "syncing" | "success" | "error";

export interface CloudSyncContextValue {
  /** Is the user connected to Google Drive? */
  isConnected: boolean;
  /** Google account info */
  googleUser: GoogleUser | null;
  /** Current sync operation status */
  syncStatus: SyncStatus;
  /** Human-readable error message */
  syncError: string | null;
  /** When the last successful sync happened */
  lastSynced: Date | null;
  /** Whether auto-sync is enabled */
  autoSync: boolean;
  /** Whether a restore-conflict dialog should be shown */
  conflictPending: boolean;
  /** Cloud backup info (exists, when modified) */
  cloudBackupInfo: { exists: boolean; modifiedTime: string | null } | null;

  /** Connect Google account and immediately sync */
  connect: () => Promise<void>;
  /** Disconnect and clear tokens */
  disconnect: () => Promise<void>;
  /** Upload current local state to Drive */
  uploadNow: (state: unknown) => Promise<void>;
  /** Download state from Drive and return it */
  downloadNow: () => Promise<unknown | null>;
  /** Toggle auto-sync preference */
  setAutoSync: (enabled: boolean) => Promise<void>;
  /** Resolve the conflict by choosing local or remote */
  resolveConflict: (choice: "local" | "remote", state: unknown) => Promise<unknown | null>;
  /** Dismiss conflict without action */
  dismissConflict: () => void;
  /** Refresh connection status */
  refreshStatus: () => Promise<void>;
}

const CloudSyncContext = createContext<CloudSyncContextValue | null>(null);

// ─── Provider ────────────────────────────────────────────────────────────────

export function CloudSyncProvider({
  children,
  getState,
  loadState,
}: {
  children: React.ReactNode;
  /** Callback to read the current FinanceState */
  getState: () => unknown;
  /** Callback to replace the FinanceState with downloaded data */
  loadState: (state: unknown) => void;
}) {
  const [isConnected,      setIsConnected]      = useState(false);
  const [googleUser,       setGoogleUser]        = useState<GoogleUser | null>(null);
  const [syncStatus,       setSyncStatus]        = useState<SyncStatus>("idle");
  const [syncError,        setSyncError]         = useState<string | null>(null);
  const [lastSynced,       setLastSynced]        = useState<Date | null>(null);
  const [autoSync,         setAutoSyncState]     = useState(false);
  const [conflictPending,  setConflictPending]   = useState(false);
  const [cloudBackupInfo,  setCloudBackupInfo]   = useState<{ exists: boolean; modifiedTime: string | null } | null>(null);

  // Debounce ref for auto-sync
  const autoSyncTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── Init on mount ────────────────────────────────────────────────────────

  useEffect(() => {
    (async () => {
      const [connected, user, lastSyncedRaw, autoSyncRaw] = await Promise.all([
        isGoogleConnected(),
        getStoredGoogleUser(),
        SecureStorage.getItem(KEY_LAST_SYNCED),
        SecureStorage.getItem(KEY_AUTO_SYNC),
      ]);

      setIsConnected(connected);
      setGoogleUser(user);
      if (lastSyncedRaw) setLastSynced(new Date(parseInt(lastSyncedRaw, 10)));
      setAutoSyncState(autoSyncRaw === "true");
    })();
  }, []);

  // ── App foreground: refresh connection + maybe sync ──────────────────────

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state: AppStateStatus) => {
      if (state === "active") {
        refreshStatus();
      }
    });
    return () => sub.remove();
  }, [isConnected, autoSync]);

  // ── Auto-sync trigger ────────────────────────────────────────────────────

  /** Call this whenever FinanceState changes and auto-sync is on */
  const triggerAutoSync = useCallback((state: unknown) => {
    if (!isConnected || !autoSync) return;
    if (autoSyncTimer.current) clearTimeout(autoSyncTimer.current);
    autoSyncTimer.current = setTimeout(async () => {
      try {
        await performUpload(state);
      } catch {
        // Silent — errors surfaced via syncStatus
      }
    }, 2000); // 2s debounce
  }, [isConnected, autoSync]);

  // ── Connect ──────────────────────────────────────────────────────────────

  const connect = useCallback(async () => {
    setSyncStatus("syncing");
    setSyncError(null);
    try {
      const result = await signInWithGoogle();
      if (!result) {
        setSyncStatus("idle");
        return;
      }
      setIsConnected(true);
      setGoogleUser(result.user);

      // Check if cloud backup exists
      const info = await getCloudBackupInfo();
      setCloudBackupInfo(info);

      if (info?.exists) {
        // Offer conflict resolution: keep local or restore from cloud
        setConflictPending(true);
        setSyncStatus("idle");
      } else {
        // No cloud data yet → upload local
        await performUpload(getState());
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erro ao conectar ao Google";
      setSyncStatus("error");
      setSyncError(msg);
    }
  }, [getState]);

  // ── Disconnect ───────────────────────────────────────────────────────────

  const disconnect = useCallback(async () => {
    await signOutFromGoogle();
    setIsConnected(false);
    setGoogleUser(null);
    setSyncStatus("idle");
    setSyncError(null);
    setLastSynced(null);
    setCloudBackupInfo(null);
    await SecureStorage.multiRemove([KEY_LAST_SYNCED, KEY_SYNC_META]);
  }, []);

  // ── Upload ───────────────────────────────────────────────────────────────

  const performUpload = useCallback(async (state: unknown): Promise<SyncMetadata> => {
    setSyncStatus("syncing");
    setSyncError(null);
    try {
      const meta = await saveToGoogleDrive(state);
      await SecureStorage.setItem(KEY_LAST_SYNCED, String(meta.syncedAt));
      await SecureStorage.setItem(KEY_SYNC_META, JSON.stringify(meta));
      setLastSynced(new Date(meta.syncedAt));
      setSyncStatus("success");
      setTimeout(() => setSyncStatus("idle"), 3000);
      return meta;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erro ao enviar para o Drive";
      setSyncStatus("error");
      setSyncError(msg);
      throw err;
    }
  }, []);

  const uploadNow = useCallback(async (state: unknown) => {
    await performUpload(state);
  }, [performUpload]);

  // ── Download ─────────────────────────────────────────────────────────────

  const downloadNow = useCallback(async (): Promise<unknown | null> => {
    setSyncStatus("syncing");
    setSyncError(null);
    try {
      const result = await loadFromGoogleDrive();
      if (!result) {
        setSyncStatus("idle");
        return null;
      }
      const ts = Date.now();
      await SecureStorage.setItem(KEY_LAST_SYNCED, String(ts));
      setLastSynced(new Date(ts));
      setSyncStatus("success");
      setTimeout(() => setSyncStatus("idle"), 3000);
      return result.state;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erro ao baixar do Drive";
      setSyncStatus("error");
      setSyncError(msg);
      return null;
    }
  }, []);

  // ── Conflict resolution ───────────────────────────────────────────────────

  const resolveConflict = useCallback(async (
    choice: "local" | "remote",
    currentState: unknown
  ): Promise<unknown | null> => {
    setConflictPending(false);
    if (choice === "local") {
      await performUpload(currentState);
      return null;
    } else {
      const remoteState = await downloadNow();
      if (remoteState) loadState(remoteState);
      return remoteState;
    }
  }, [performUpload, downloadNow, loadState]);

  const dismissConflict = useCallback(() => setConflictPending(false), []);

  // ── Refresh status ────────────────────────────────────────────────────────

  const refreshStatus = useCallback(async () => {
    const [connected, user] = await Promise.all([
      isGoogleConnected(),
      getStoredGoogleUser(),
    ]);
    setIsConnected(connected);
    setGoogleUser(user);

    if (connected) {
      const info = await getCloudBackupInfo();
      setCloudBackupInfo(info);
    }
  }, []);

  // ── Toggle auto-sync ──────────────────────────────────────────────────────

  const setAutoSync = useCallback(async (enabled: boolean) => {
    setAutoSyncState(enabled);
    await SecureStorage.setItem(KEY_AUTO_SYNC, enabled ? "true" : "false");
  }, []);

  // ── Context value ─────────────────────────────────────────────────────────

  const value = useMemo<CloudSyncContextValue>(() => ({
    isConnected,
    googleUser,
    syncStatus,
    syncError,
    lastSynced,
    autoSync,
    conflictPending,
    cloudBackupInfo,
    connect,
    disconnect,
    uploadNow,
    downloadNow,
    setAutoSync,
    resolveConflict,
    dismissConflict,
    refreshStatus,
    triggerAutoSync,
  } as CloudSyncContextValue & { triggerAutoSync: typeof triggerAutoSync }), [
    isConnected, googleUser, syncStatus, syncError, lastSynced,
    autoSync, conflictPending, cloudBackupInfo,
    connect, disconnect, uploadNow, downloadNow,
    setAutoSync, resolveConflict, dismissConflict, refreshStatus,
    triggerAutoSync,
  ]);

  return (
    <CloudSyncContext.Provider value={value}>
      {children}
    </CloudSyncContext.Provider>
  );
}

// ─── Hook ────────────────────────────────────────────────────────────────────

export function useCloudSync(): CloudSyncContextValue {
  const ctx = useContext(CloudSyncContext);
  if (!ctx) throw new Error("useCloudSync must be used inside <CloudSyncProvider>");
  return ctx;
}

// Also export triggerAutoSync as an extended hook
export function useCloudSyncAuto(): CloudSyncContextValue & {
  triggerAutoSync: (state: unknown) => void;
} {
  return useContext(CloudSyncContext) as any;
}
