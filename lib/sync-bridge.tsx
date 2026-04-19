/**
 * SyncBridge — dispara sync para o Google Drive quando há alterações pendentes.
 * Lê do Zustand store e chama uploadNow() do CloudSyncContext.
 */
import { useEffect, useRef } from "react";
import { useAppStore } from "./store/index";
import { useCloudSync } from "./cloud-sync-context";

export function SyncBridge() {
  const pendingChanges = useAppStore((s) => s.pendingChanges);
  const syncEnabled = useAppStore((s) => s.syncEnabled);
  const months = useAppStore((s) => s.months);
  const settings = useAppStore((s) => s.settings);
  const currentMonth = useAppStore((s) => s.currentMonth);
  const currentYear = useAppStore((s) => s.currentYear);
  const resetPendingChanges = useAppStore((s) => s.resetPendingChanges);

  const cloudSync = useCloudSync?.();
  const uploadNow = cloudSync?.uploadNow;
  const isConnected = cloudSync?.isConnected;

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!syncEnabled || !isConnected || !uploadNow || pendingChanges === 0) return;

    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      try {
        const state = { months, settings, currentMonth, currentYear };
        await uploadNow(state);
        resetPendingChanges();
      } catch {
        // Upload errors are handled inside cloud-sync-context
      }
    }, 2000);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [pendingChanges, syncEnabled, isConnected]);

  return null;
}
