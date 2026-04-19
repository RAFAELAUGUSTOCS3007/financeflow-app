import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
  ActivityIndicator,
  Platform,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useAuth } from "@/hooks/use-auth";
import { startOAuthLogin } from "@/constants/oauth";
import { useColors } from "@/hooks/use-colors";
import * as Haptics from "expo-haptics";

export default function LoginScreen() {
  const { isAuthenticated, loading } = useAuth();
  const colors = useColors();
  const [signingIn, setSigningIn] = useState(false);

  // Animations
  const logoAnim = useRef(new Animated.Value(0)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(40)).current;
  const btnAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.sequence([
      Animated.timing(logoAnim, { toValue: 1, duration: 700, easing: Easing.out(Easing.back(1.2)), useNativeDriver: true }),
      Animated.parallel([
        Animated.timing(fadeAnim, { toValue: 1, duration: 500, useNativeDriver: true }),
        Animated.timing(slideAnim, { toValue: 0, duration: 500, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      ]),
      Animated.timing(btnAnim, { toValue: 1, duration: 400, useNativeDriver: true }),
    ]).start();
  }, []);

  useEffect(() => {
    if (!loading && isAuthenticated) {
      router.replace("/(tabs)");
    }
  }, [isAuthenticated, loading]);

  const handleLogin = async () => {
    if (Platform.OS !== "web") {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
    setSigningIn(true);
    try {
      await startOAuthLogin();
    } catch (e) {
      setSigningIn(false);
    }
  };

  if (loading) {
    return (
      <View style={[styles.loadingContainer, { backgroundColor: "#0f172a" }]}>
        <ActivityIndicator size="large" color="#6366f1" />
      </View>
    );
  }

  return (
    <LinearGradient colors={["#0f172a", "#1e1b4b", "#0f172a"]} style={styles.container}>
      {/* Background decorative circles */}
      <View style={[styles.circle1, { backgroundColor: "rgba(99,102,241,0.12)" }]} />
      <View style={[styles.circle2, { backgroundColor: "rgba(139,92,246,0.08)" }]} />

      {/* Logo */}
      <Animated.View style={[styles.logoContainer, { opacity: logoAnim, transform: [{ scale: logoAnim }] }]}>
        <View style={styles.logoRing}>
          <LinearGradient colors={["#6366f1", "#8b5cf6"]} style={styles.logoGradient}>
            <Text style={styles.logoEmoji}>💰</Text>
          </LinearGradient>
        </View>
      </Animated.View>

      {/* Title */}
      <Animated.View style={[styles.titleContainer, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
        <Text style={styles.appName}>FinanceFlow</Text>
        <Text style={styles.tagline}>Seu dinheiro, sob controle</Text>

        {/* Feature pills */}
        <View style={styles.pillsRow}>
          {["📊 Gráficos", "☁️ Nuvem", "🔒 Seguro"].map((pill) => (
            <View key={pill} style={styles.pill}>
              <Text style={styles.pillText}>{pill}</Text>
            </View>
          ))}
        </View>
      </Animated.View>

      {/* Login Button */}
      <Animated.View style={[styles.btnContainer, { opacity: btnAnim }]}>
        <Pressable
          onPress={handleLogin}
          disabled={signingIn}
          style={({ pressed }) => [
            styles.googleBtn,
            pressed && { transform: [{ scale: 0.97 }], opacity: 0.9 },
          ]}
        >
          <LinearGradient
            colors={["#ffffff", "#f8fafc"]}
            style={styles.googleBtnGradient}
          >
            {signingIn ? (
              <ActivityIndicator size="small" color="#6366f1" />
            ) : (
              <Text style={styles.googleIcon}>G</Text>
            )}
            <Text style={styles.googleBtnText}>
              {signingIn ? "Entrando..." : "Continuar com Google"}
            </Text>
          </LinearGradient>
        </Pressable>

        <Text style={styles.disclaimer}>
          Ao continuar, você concorda com os termos de uso.{"\n"}Seus dados são criptografados e seguros.
        </Text>
      </Animated.View>

      {/* Bottom version */}
      <Text style={styles.version}>FinanceFlow v2.0</Text>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
  },
  circle1: {
    position: "absolute",
    width: 300,
    height: 300,
    borderRadius: 150,
    top: -80,
    right: -80,
  },
  circle2: {
    position: "absolute",
    width: 250,
    height: 250,
    borderRadius: 125,
    bottom: 60,
    left: -100,
  },
  logoContainer: {
    marginBottom: 40,
    alignItems: "center",
  },
  logoRing: {
    width: 100,
    height: 100,
    borderRadius: 50,
    padding: 3,
    backgroundColor: "rgba(99,102,241,0.3)",
  },
  logoGradient: {
    flex: 1,
    borderRadius: 47,
    alignItems: "center",
    justifyContent: "center",
  },
  logoEmoji: {
    fontSize: 44,
  },
  titleContainer: {
    alignItems: "center",
    marginBottom: 56,
  },
  appName: {
    fontSize: 38,
    fontWeight: "800",
    color: "#ffffff",
    letterSpacing: -1,
    marginBottom: 8,
  },
  tagline: {
    fontSize: 16,
    color: "rgba(255,255,255,0.6)",
    marginBottom: 24,
    letterSpacing: 0.3,
  },
  pillsRow: {
    flexDirection: "row",
    gap: 10,
  },
  pill: {
    backgroundColor: "rgba(99,102,241,0.2)",
    borderWidth: 1,
    borderColor: "rgba(99,102,241,0.4)",
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  pillText: {
    color: "rgba(255,255,255,0.8)",
    fontSize: 12,
    fontWeight: "600",
  },
  btnContainer: {
    width: "100%",
    alignItems: "center",
    gap: 20,
  },
  googleBtn: {
    width: "100%",
    borderRadius: 16,
    overflow: "hidden",
    shadowColor: "#6366f1",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.4,
    shadowRadius: 20,
    elevation: 12,
  },
  googleBtnGradient: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 18,
    paddingHorizontal: 24,
    gap: 12,
  },
  googleIcon: {
    fontSize: 20,
    fontWeight: "800",
    color: "#4285F4",
  },
  googleBtnText: {
    fontSize: 17,
    fontWeight: "700",
    color: "#1e293b",
    letterSpacing: 0.2,
  },
  disclaimer: {
    fontSize: 12,
    color: "rgba(255,255,255,0.35)",
    textAlign: "center",
    lineHeight: 18,
  },
  version: {
    position: "absolute",
    bottom: 32,
    fontSize: 12,
    color: "rgba(255,255,255,0.2)",
  },
});
