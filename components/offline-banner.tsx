/**
 * components/offline-banner.tsx
 * Banner sutil que aparece quando o dispositivo está sem conexão.
 */

import React, { useEffect, useRef } from "react";
import { Animated, StyleSheet, Text, View } from "react-native";
import { useNetworkStatus } from "@/lib/network-monitor";
import { useAppStore } from "@/lib/store/index";

export function OfflineBanner() {
  const { isOffline } = useNetworkStatus();
  const pendingChanges = useAppStore((s) => s.pendingChanges);
  const translateY = useRef(new Animated.Value(-36)).current;

  useEffect(() => {
    Animated.timing(translateY, {
      toValue: isOffline ? 0 : -36,
      duration: 300,
      useNativeDriver: true,
    }).start();
  }, [isOffline, translateY]);

  // Don't render anything when online to avoid layout overhead
  if (!isOffline) return null;

  return (
    <Animated.View style={[styles.banner, { transform: [{ translateY }] }]}>
      <View style={styles.dot} />
      <Text style={styles.text}>
        Sem conexão{pendingChanges > 0 ? ` · ${pendingChanges} alteração(ões) pendente(s)` : ""}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  banner: {
    position: "absolute",
    top: 0, left: 0, right: 0,
    height: 32,
    backgroundColor: "#1A1200",
    borderBottomWidth: 1,
    borderBottomColor: "#FFBB45",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    zIndex: 999,
  },
  dot: {
    width: 6, height: 6,
    borderRadius: 3,
    backgroundColor: "#FFBB45",
  },
  text: { color: "#FFBB45", fontSize: 11, fontWeight: "700", letterSpacing: 0.3 },
});
