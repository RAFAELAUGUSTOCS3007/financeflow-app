/**
 * lib/network-monitor.tsx
 * Monitora conectividade e processa a offline queue ao reconectar.
 */
import { useEffect, useRef, useCallback, useState } from "react";
import NetInfo, { type NetInfoState } from "@react-native-community/netinfo";
import { useAppStore } from "./store/index";
import { processQueue, getPendingCount } from "./offline-queue";
import { useCloudSync } from "./cloud-sync-context";

export function NetworkMonitor() {
  const setSyncStatus = useAppStore((s) => s.setSyncStatus);
  const setSyncError  = useAppStore((s) => s.setSyncError);
  const setLastSyncedAt = useAppStore((s) => s.setLastSyncedAt);
  const syncEnabled   = useAppStore((s) => s.syncEnabled);
  const months        = useAppStore((s) => s.months);
  const settings      = useAppStore((s) => s.settings);
  const currentMonth  = useAppStore((s) => s.currentMonth);
  const currentYear   = useAppStore((s) => s.currentYear);

  const wasOfflineRef  = useRef(false);
  const processingRef  = useRef(false);
  const cloudSync      = useCloudSync?.();
  const uploadNow      = cloudSync?.uploadNow;
  const isConnected    = cloudSync?.isConnected;

  const handleReconnect = useCallback(async () => {
    if (!syncEnabled || !isConnected || !uploadNow || processingRef.current) return;
    const pending = await getPendingCount();
    if (pending === 0) return;

    processingRef.current = true;
    setSyncStatus("syncing");

    try {
      const state = { months, settings, currentMonth, currentYear };
      const { processed, failed } = await processQueue(async () => {
        await uploadNow(state);
      });
      if (failed > 0) {
        setSyncError(`${failed} operação(ões) falharam após 5 tentativas.`);
      } else if (processed > 0) {
        setLastSyncedAt(new Date().toISOString());
      }
    } catch (err: any) {
      setSyncError(err?.message ?? "Erro ao processar queue offline.");
    } finally {
      processingRef.current = false;
    }
  }, [syncEnabled, isConnected, uploadNow, months, settings, currentMonth, currentYear]);

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state: NetInfoState) => {
      const connected = state.isConnected ?? false;
      if (connected && wasOfflineRef.current) handleReconnect();
      wasOfflineRef.current = !connected;
    });
    return () => unsubscribe();
  }, [handleReconnect]);

  return null;
}

export function useNetworkStatus() {
  const [isConnected, setIsConnected] = useState<boolean | null>(null);
  const [isWifi, setIsWifi] = useState(false);

  useEffect(() => {
    const unsub = NetInfo.addEventListener((state: NetInfoState) => {
      setIsConnected(state.isConnected ?? false);
      setIsWifi(state.type === "wifi");
    });
    NetInfo.fetch().then((state: NetInfoState) => {
      setIsConnected(state.isConnected ?? false);
      setIsWifi(state.type === "wifi");
    });
    return () => unsub();
  }, []);

  return { isConnected, isWifi, isOffline: isConnected === false };
}
