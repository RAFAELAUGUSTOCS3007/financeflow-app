import "@/global.css";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useMemo, useState } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import "react-native-reanimated";
import { Platform } from "react-native";
import "@/lib/_core/nativewind-pressable";
import { ThemeProvider } from "@/lib/theme-provider";
import { initManusRuntime, subscribeSafeAreaInsets } from "@/lib/_core/manus-runtime";
import {
  SafeAreaFrameContext,
  SafeAreaInsetsContext,
  SafeAreaProvider,
  initialWindowMetrics,
} from "react-native-safe-area-context";
import type { EdgeInsets, Metrics, Rect } from "react-native-safe-area-context";

import { trpc, createTRPCClient } from "@/lib/trpc";
import { FinanceProvider } from "@/lib/finance-context";
import { CloudSyncProvider } from "@/lib/cloud-sync-context";
import { SyncBridge } from "@/lib/sync-bridge";
import { useAppStore } from "@/lib/store/index";
import { useThemeContext } from "@/lib/theme-provider";
import { NetworkMonitor } from "@/lib/network-monitor";
import { OfflineBanner } from "@/components/offline-banner";
import { SecureStorage } from "@/lib/secure-storage";

// ─── Store boot ───────────────────────────────────────────────────────────────
// Load persisted finance data into Zustand on app start.

function StoreBootstrap({ children }: { children: React.ReactNode }) {
  const loadFromStorage = useAppStore((s) => s.loadFromStorage);
  const loadBudgets = useAppStore((s) => s.loadBudgets);
  const loadThemePreference = useAppStore((s) => s.loadThemePreference);
  const { setColorScheme } = useThemeContext?.() ?? {};

  useEffect(() => {
    const boot = async () => {
      // Migrate any plaintext data from before encryption was added
      await SecureStorage.migrateFromPlaintext([
        "@financeflow_data_v2",
        "@financeflow_budgets_v1",
        "@financeflow_theme_v1",
      ]);

      await loadFromStorage();
      await loadBudgets();
      const pref = await loadThemePreference();
      if (pref !== "system" && setColorScheme) setColorScheme(pref as any);
    };

    boot();
  }, []);

  return <>{children}</>;
}

// ─── CloudSync wrapper ────────────────────────────────────────────────────────
// Reads from Zustand store directly — no longer needs FinanceContext.

function CloudSyncProviderWrapper({ children }: { children: React.ReactNode }) {
  const months = useAppStore((s) => s.months);
  const settings = useAppStore((s) => s.settings);
  const currentMonth = useAppStore((s) => s.currentMonth);
  const currentYear = useAppStore((s) => s.currentYear);
  const isLoaded = useAppStore((s) => s.isLoaded);
  const loadState = useAppStore((s) => s.loadState);

  const getState = useCallback(
    () => ({ months, settings, currentMonth, currentYear, isLoaded }),
    [months, settings, currentMonth, currentYear, isLoaded]
  );

  const handleLoadState = useCallback(
    (s: unknown) => loadState(s as any),
    [loadState]
  );

  return (
    <CloudSyncProvider getState={getState} loadState={handleLoadState}>
      {children}
    </CloudSyncProvider>
  );
}

// ─── Constants ────────────────────────────────────────────────────────────────

const DEFAULT_WEB_INSETS: EdgeInsets = { top: 0, right: 0, bottom: 0, left: 0 };
const DEFAULT_WEB_FRAME: Rect = { x: 0, y: 0, width: 0, height: 0 };

export const unstable_settings = { anchor: "(tabs)" };

// ─── QueryClient with smart cache defaults ────────────────────────────────────

function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // Don't refetch when window regains focus — not relevant for mobile
        refetchOnWindowFocus: false,
        // Retry once on network errors, not for 4xx
        retry: (failureCount, error: any) =>
          failureCount < 1 && !([400, 401, 403, 404].includes(error?.status)),
        // 30s stale time as default — individual queries override this
        staleTime: 30 * 1000,
        // Keep unused queries in memory for 5min
        gcTime: 5 * 60 * 1000,
      },
      mutations: {
        // Don't retry mutations — financial data mutations must be explicit
        retry: false,
      },
    },
  });
}

// ─── Root layout ──────────────────────────────────────────────────────────────

export default function RootLayout() {
  const initialInsets = initialWindowMetrics?.insets ?? DEFAULT_WEB_INSETS;
  const initialFrame = initialWindowMetrics?.frame ?? DEFAULT_WEB_FRAME;

  const [insets, setInsets] = useState<EdgeInsets>(initialInsets);
  const [frame, setFrame] = useState<Rect>(initialFrame);

  useEffect(() => { initManusRuntime(); }, []);

  const handleSafeAreaUpdate = useCallback((metrics: Metrics) => {
    setInsets(metrics.insets);
    setFrame(metrics.frame);
  }, []);

  useEffect(() => {
    if (Platform.OS !== "web") return;
    const unsub = subscribeSafeAreaInsets(handleSafeAreaUpdate);
    return () => unsub();
  }, [handleSafeAreaUpdate]);

  // Stable QueryClient — created once, never recreated
  const [queryClient] = useState(createQueryClient);
  const [trpcClient] = useState(() => createTRPCClient());

  const providerInitialMetrics = useMemo(() => {
    const metrics = initialWindowMetrics ?? { insets: initialInsets, frame: initialFrame };
    return {
      ...metrics,
      insets: {
        ...metrics.insets,
        top: Math.max(metrics.insets.top, 16),
        bottom: Math.max(metrics.insets.bottom, 12),
      },
    };
  }, [initialInsets, initialFrame]);

  const content = (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <trpc.Provider client={trpcClient} queryClient={queryClient}>
        <QueryClientProvider client={queryClient}>
          {/* Boot Zustand store from AsyncStorage */}
          <StoreBootstrap>
            {/* FinanceProvider is now a no-op shim for backwards compat */}
            <FinanceProvider>
              <CloudSyncProviderWrapper>
                <SyncBridge />
                <NetworkMonitor />
                <OfflineBanner />
                <Stack screenOptions={{ headerShown: false }}>
                  <Stack.Screen name="(tabs)" />
                  <Stack.Screen name="oauth/callback" />
                  <Stack.Screen name="oauth/google-callback" />
                  <Stack.Screen name="add-transaction" options={{ presentation: "modal" }} />
                  <Stack.Screen name="credit" options={{ presentation: "modal" }} />
                  <Stack.Screen name="export-report" options={{ presentation: "modal" }} />
                  <Stack.Screen name="cloud-sync" options={{ presentation: "modal" }} />
                  <Stack.Screen name="budgets" options={{ presentation: "modal" }} />
                  <Stack.Screen name="score" options={{ presentation: "modal" }} />
                  <Stack.Screen name="onboarding" options={{ presentation: "fullScreenModal", gestureEnabled: false }} />
                  <Stack.Screen name="welcome" options={{ presentation: "fullScreenModal", gestureEnabled: false }} />
                  <Stack.Screen name="login" options={{ presentation: "fullScreenModal", gestureEnabled: false }} />
                </Stack>
                <StatusBar style="auto" />
              </CloudSyncProviderWrapper>
            </FinanceProvider>
          </StoreBootstrap>
        </QueryClientProvider>
      </trpc.Provider>
    </GestureHandlerRootView>
  );

  if (Platform.OS === "web") {
    return (
      <ThemeProvider>
        <SafeAreaProvider initialMetrics={providerInitialMetrics}>
          <SafeAreaFrameContext.Provider value={frame}>
            <SafeAreaInsetsContext.Provider value={insets}>
              {content}
            </SafeAreaInsetsContext.Provider>
          </SafeAreaFrameContext.Provider>
        </SafeAreaProvider>
      </ThemeProvider>
    );
  }

  return (
    <ThemeProvider>
      <SafeAreaProvider initialMetrics={providerInitialMetrics}>{content}</SafeAreaProvider>
    </ThemeProvider>
  );
}
