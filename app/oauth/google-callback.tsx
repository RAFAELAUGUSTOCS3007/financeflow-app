/**
 * Google OAuth callback screen
 *
 * expo-web-browser.openAuthSessionAsync handles the redirect automatically
 * on native platforms — this screen is only needed for WEB.
 *
 * On web, Google redirects here with ?code=...&state=...
 * We just need to close the window so the opener can read the URL.
 */

import { useEffect } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useColors } from "@/hooks/use-colors";

export default function GoogleCallbackScreen() {
  const colors = useColors();

  useEffect(() => {
    // On web, expo-web-browser reads the URL before this component mounts,
    // so we just need to show a brief "closing..." state.
    // Nothing to do on native (this route is never opened on native).
  }, []);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 16 }}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={{ color: colors.muted, fontSize: 14 }}>Concluindo autenticação…</Text>
      </View>
    </SafeAreaView>
  );
}
