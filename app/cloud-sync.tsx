/**
 * Tela de Backup em Nuvem — simplificada para usuário leigo
 * Estado 1: Não conectado → foco total no benefício e botão grande
 * Estado 2: Conectado → mostra status simples e 2 ações claras
 */

import React, { useCallback, useEffect, useRef } from "react";
import {
  Alert,
  Animated,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { ScreenContainer } from "@/components/screen-container";
import { useCloudSync } from "@/lib/cloud-sync-context";
import { useFinance } from "@/lib/finance-context";
import { router } from "expo-router";

const NEON = "#AAFF00";
const NEON_DIM = "rgba(170,255,0,0.12)";
const BG = "#0A0A0F";
const SURFACE = "#17171D";
const SURFACE_2 = "#1E1E26";
const BORDER = "#252530";
const TEXT = "#F2F2FF";
const TEXT_2 = "#C8C8E0";
const MUTED = "#7A7A96";
const GREEN = "#00E5A0";
const RED = "#FF6060";

function formatLastSynced(d: Date | null): string {
  if (!d) return "Nunca sincronizado";
  const diff = Date.now() - d.getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "Agora mesmo";
  if (mins < 60) return `Há ${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `Há ${hours}h`;
  return d.toLocaleDateString("pt-BR");
}

export default function CloudSyncScreen() {
  const { state } = useFinance();
  const {
    isConnected, googleUser, syncStatus, syncError, lastSynced,
    connect, disconnect, uploadNow, downloadNow,
  } = useCloudSync();

  const spinAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (syncStatus === "syncing") {
      Animated.loop(
        Animated.timing(spinAnim, { toValue: 1, duration: 1000, easing: Easing.linear, useNativeDriver: true })
      ).start();
    } else {
      spinAnim.setValue(0);
    }
  }, [syncStatus]);

  const handleConnect = useCallback(async () => {
    try {
      await connect();
    } catch (err: any) {
      Alert.alert("Não foi possível conectar", err?.message ?? "Tente novamente.");
    }
  }, [connect]);

  const handleSyncNow = useCallback(async () => {
    try {
      await uploadNow({ months: state.months, settings: state.settings });
      Alert.alert("✓ Pronto!", "Seus dados foram salvos na nuvem.");
    } catch (err: any) {
      Alert.alert("Erro ao salvar", err?.message ?? "Verifique sua conexão.");
    }
  }, [uploadNow, state]);

  const handleRestore = useCallback(() => {
    Alert.alert(
      "Restaurar backup?",
      "Isso vai substituir seus dados atuais pelos dados da nuvem. Continuar?",
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Restaurar", style: "destructive",
          onPress: async () => {
            try {
              const restored = await downloadNow();
              if (!restored) {
                Alert.alert("Nenhum backup", "Não encontramos dados salvos na nuvem.");
              } else {
                Alert.alert("✓ Restaurado!", "Seus dados foram recuperados da nuvem.");
              }
            } catch (err: any) {
              Alert.alert("Erro", err?.message ?? "Tente novamente.");
            }
          },
        },
      ]
    );
  }, [downloadNow]);

  const handleDisconnect = useCallback(() => {
    Alert.alert(
      "Desconectar?",
      "Seus dados locais continuarão salvos no aparelho, mas o backup automático será desativado.",
      [
        { text: "Cancelar", style: "cancel" },
        { text: "Desconectar", style: "destructive", onPress: disconnect },
      ]
    );
  }, [disconnect]);

  const spin = spinAnim.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });

  // ═══════════════════════════════════════════════════════════════════════════
  // ESTADO 1: NÃO CONECTADO — foco no benefício
  // ═══════════════════════════════════════════════════════════════════════════
  if (!isConnected) {
    return (
      <ScreenContainer containerClassName="bg-background">
        <ScrollView contentContainerStyle={{ flexGrow: 1, paddingBottom: 40 }}>
          {/* Top bar */}
          <View style={styles.topBar}>
            <Pressable onPress={() => router.back()} hitSlop={12}>
              <Text style={{ color: NEON, fontSize: 15, fontWeight: "600" }}>← Voltar</Text>
            </Pressable>
          </View>

          {/* Hero */}
          <View style={styles.hero}>
            <View style={styles.heroIcon}>
              <Text style={{ fontSize: 48 }}>☁️</Text>
            </View>
            <Text style={styles.heroTitle}>Backup Automático</Text>
            <Text style={styles.heroSub}>
              Nunca mais perca seus dados financeiros se trocar de celular
            </Text>
          </View>

          {/* Benefits */}
          <View style={styles.benefitsCard}>
            {[
              ["🔒", "100% privado", "Dados salvos na SUA conta do Google. Ninguém mais acessa."],
              ["🔄", "Automático", "Sincroniza 2 segundos depois de cada alteração."],
              ["📱", "Em qualquer celular", "Entre com a mesma conta Google e recupere tudo."],
              ["🆓", "Sem custo", "Usa o Google Drive gratuito que você já tem."],
            ].map(([emoji, title, desc]) => (
              <View key={title} style={styles.benefitRow}>
                <Text style={styles.benefitEmoji}>{emoji}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.benefitTitle}>{title}</Text>
                  <Text style={styles.benefitDesc}>{desc}</Text>
                </View>
              </View>
            ))}
          </View>

          {/* Main CTA */}
          <Pressable
            onPress={handleConnect}
            disabled={syncStatus === "syncing"}
            style={({ pressed }) => [styles.mainCta, { opacity: pressed || syncStatus === "syncing" ? 0.85 : 1 }]}
          >
            <Text style={styles.googleG}>G</Text>
            <Text style={styles.mainCtaText}>
              {syncStatus === "syncing" ? "Conectando..." : "Ativar com Google"}
            </Text>
          </Pressable>

          {syncError && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>⚠️ {syncError}</Text>
            </View>
          )}

          <Text style={styles.legal}>
            Ao continuar, você autoriza o FinanceFlow a criar uma pasta privada no seu Google Drive.
            Podemos ver apenas os arquivos que criamos.
          </Text>
        </ScrollView>
      </ScreenContainer>
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // ESTADO 2: CONECTADO — status simples e ações claras
  // ═══════════════════════════════════════════════════════════════════════════
  return (
    <ScreenContainer containerClassName="bg-background">
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        <View style={styles.topBar}>
          <Pressable onPress={() => router.back()} hitSlop={12}>
            <Text style={{ color: NEON, fontSize: 15, fontWeight: "600" }}>← Voltar</Text>
          </Pressable>
        </View>

        {/* Status card */}
        <View style={styles.statusCard}>
          <View style={styles.statusTop}>
            <Animated.Text style={[styles.statusIcon, syncStatus === "syncing" ? { transform: [{ rotate: spin }] } : null]}>
              {syncStatus === "syncing" ? "⟳" :
               syncStatus === "error" ? "⚠" : "✓"}
            </Animated.Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.statusLabel}>
                {syncStatus === "syncing" ? "Sincronizando..." :
                 syncStatus === "error" ? "Erro na sincronização" :
                 "Backup ativo"}
              </Text>
              <Text style={styles.statusSub}>
                {syncError ?? (lastSynced ? `Último: ${formatLastSynced(lastSynced)}` : "Aguardando primeira sincronização")}
              </Text>
            </View>
          </View>

          {googleUser && (
            <View style={styles.googleBox}>
              <View style={styles.avatar}>
                <Text style={{ color: NEON, fontSize: 14, fontWeight: "900" }}>
                  {googleUser.name?.[0]?.toUpperCase() ?? "?"}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.googleName}>{googleUser.name}</Text>
                <Text style={styles.googleEmail}>{googleUser.email}</Text>
              </View>
            </View>
          )}
        </View>

        {/* Quick actions */}
        <View style={{ gap: 10, marginHorizontal: 16, marginTop: 4 }}>
          <Pressable onPress={handleSyncNow} disabled={syncStatus === "syncing"} style={styles.actionBtn}>
            <Text style={styles.actionEmoji}>☁️</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.actionTitle}>Fazer backup agora</Text>
              <Text style={styles.actionDesc}>Envia seus dados atuais para a nuvem</Text>
            </View>
            <Text style={{ color: NEON, fontSize: 20 }}>→</Text>
          </Pressable>

          <Pressable onPress={handleRestore} disabled={syncStatus === "syncing"} style={styles.actionBtn}>
            <Text style={styles.actionEmoji}>📥</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.actionTitle}>Restaurar da nuvem</Text>
              <Text style={styles.actionDesc}>Substitui os dados locais pelos da nuvem</Text>
            </View>
            <Text style={{ color: NEON, fontSize: 20 }}>→</Text>
          </Pressable>
        </View>

        {/* Disconnect */}
        <Pressable onPress={handleDisconnect} style={styles.disconnectBtn}>
          <Text style={styles.disconnectText}>Desconectar Google Drive</Text>
        </Pressable>
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  topBar: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 8 },

  // Hero (disconnected state)
  hero: { alignItems: "center", paddingHorizontal: 24, paddingTop: 12, paddingBottom: 24 },
  heroIcon: {
    width: 100, height: 100, borderRadius: 50,
    backgroundColor: NEON_DIM, borderWidth: 2, borderColor: NEON,
    alignItems: "center", justifyContent: "center", marginBottom: 16,
  },
  heroTitle: { color: TEXT, fontSize: 28, fontWeight: "900", letterSpacing: -0.5, textAlign: "center", marginBottom: 8 },
  heroSub: { color: TEXT_2, fontSize: 15, textAlign: "center", lineHeight: 22, maxWidth: 320 },

  benefitsCard: {
    marginHorizontal: 16, marginBottom: 20,
    backgroundColor: SURFACE, borderRadius: 16, padding: 18, gap: 16,
    borderWidth: 1, borderColor: BORDER,
  },
  benefitRow: { flexDirection: "row", gap: 14, alignItems: "flex-start" },
  benefitEmoji: { fontSize: 22, marginTop: 1 },
  benefitTitle: { color: TEXT, fontSize: 14, fontWeight: "700", marginBottom: 3 },
  benefitDesc: { color: MUTED, fontSize: 12, lineHeight: 17 },

  mainCta: {
    marginHorizontal: 16, marginBottom: 12,
    backgroundColor: NEON, borderRadius: 14, paddingVertical: 16,
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10,
  },
  googleG: {
    width: 24, height: 24, borderRadius: 12,
    backgroundColor: BG, color: NEON, textAlign: "center",
    fontSize: 16, fontWeight: "900", lineHeight: 24,
  },
  mainCtaText: { color: BG, fontSize: 15, fontWeight: "900", letterSpacing: 0.5 },

  errorBox: {
    marginHorizontal: 16, padding: 12,
    backgroundColor: "rgba(255,96,96,0.1)", borderRadius: 10,
    borderWidth: 1, borderColor: "rgba(255,96,96,0.3)",
  },
  errorText: { color: RED, fontSize: 12, fontWeight: "600" },

  legal: { color: MUTED, fontSize: 11, textAlign: "center", marginHorizontal: 32, marginTop: 12, lineHeight: 16 },

  // Connected state
  statusCard: {
    marginHorizontal: 16, marginBottom: 16,
    backgroundColor: SURFACE, borderRadius: 16, padding: 18,
    borderWidth: 1, borderColor: BORDER,
  },
  statusTop: { flexDirection: "row", gap: 14, alignItems: "center" },
  statusIcon: { fontSize: 32, color: NEON, width: 40, textAlign: "center" },
  statusLabel: { color: TEXT, fontSize: 17, fontWeight: "700", marginBottom: 3 },
  statusSub: { color: MUTED, fontSize: 12 },

  googleBox: {
    flexDirection: "row", alignItems: "center", gap: 12,
    marginTop: 16, paddingTop: 16, borderTopWidth: 1, borderTopColor: BORDER,
  },
  avatar: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: NEON_DIM, borderWidth: 1.5, borderColor: NEON,
    alignItems: "center", justifyContent: "center",
  },
  googleName: { color: TEXT, fontSize: 13, fontWeight: "700" },
  googleEmail: { color: MUTED, fontSize: 11 },

  actionBtn: {
    flexDirection: "row", alignItems: "center", gap: 14,
    backgroundColor: SURFACE, borderRadius: 12, padding: 14,
    borderWidth: 1, borderColor: BORDER,
  },
  actionEmoji: { fontSize: 26 },
  actionTitle: { color: TEXT, fontSize: 14, fontWeight: "700", marginBottom: 2 },
  actionDesc: { color: MUTED, fontSize: 11 },

  disconnectBtn: {
    marginHorizontal: 16, marginTop: 24, padding: 12, alignItems: "center",
  },
  disconnectText: { color: RED, fontSize: 13, fontWeight: "600" },
});
