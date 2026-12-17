import React, { useEffect } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { MiloOrb } from "../src/components/MiloOrb";
import { useMilo } from "../src/context/MiloContext";
import { MILO_COLORS } from "../src/theme/tokens";

export default function EntryScreen() {
  const router = useRouter();
  const { senior, loadingProfile } = useMilo();

  useEffect(() => {
    if (loadingProfile) return;
    if (senior) {
      router.replace("/(tabs)");
    } else {
      router.replace("/onboarding");
    }
  }, [loadingProfile, router, senior]);

  return (
    <LinearGradient colors={["#050B0C", "#09181A", "#050B0C"]} style={styles.container}>
      <MiloOrb expression="calm" size={112} />
      <ActivityIndicator size="large" color={MILO_COLORS.tealGlow} style={{ marginTop: 22 }} />
      <Text style={styles.label}>Waking MILO...</Text>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  label: {
    marginTop: 12,
    fontSize: 15,
    fontWeight: "600",
    color: MILO_COLORS.inkSecondary,
    letterSpacing: 0.4,
  },
});
