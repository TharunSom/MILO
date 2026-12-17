import React from "react";
import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { PhoneCall, ShieldAlert, X } from "lucide-react-native";
import { MiloOrb } from "../src/components/MiloOrb";
import { useMilo } from "../src/context/MiloContext";
import { MILO_COLORS } from "../src/theme/tokens";

export default function SOSScreen() {
  const router = useRouter();
  const { senior, triggerSOS } = useMilo();

  return (
    <LinearGradient colors={["#050B0C", "#180B10", "#050B0C"]} style={{ flex: 1 }}>
      <SafeAreaView style={styles.safe}>
        <View style={styles.topRow}>
          <Text style={styles.title}>Safety &amp; Immediate Help</Text>
          <Pressable onPress={() => router.back()} style={styles.closeBtn}>
            <X size={19} color={MILO_COLORS.ink} />
          </Pressable>
        </View>

        <View style={styles.body}>
          <MiloOrb expression="care" size={126} />
          <Text style={styles.heading}>You are never alone.</Text>
          <Text style={styles.desc}>
            Notify your authorized family caregiver immediately or connect with 24/7 free support.
          </Text>

          <Pressable onPress={() => void triggerSOS()} style={styles.sosBtn}>
            <ShieldAlert size={20} color="#FFFFFF" />
            <Text style={styles.sosBtnText}>Send Caregiver SOS Alert</Text>
          </Pressable>

          {senior?.emergency_contact_phone && (
            <Pressable
              onPress={() => void Linking.openURL(`tel:${senior.emergency_contact_phone}`)}
              style={styles.callCard}
            >
              <PhoneCall size={20} color={MILO_COLORS.tealGlow} />
              <View style={{ flex: 1 }}>
                <Text style={styles.callTitle}>
                  Call {senior.emergency_contact_name || "Emergency Contact"}
                </Text>
                <Text style={styles.callSub}>{senior.emergency_contact_phone}</Text>
              </View>
            </Pressable>
          )}

          <Pressable
            onPress={() => void Linking.openURL("tel:14416")}
            style={styles.helplineCard}
          >
            <PhoneCall size={20} color={MILO_COLORS.goldGlow} />
            <View style={{ flex: 1 }}>
              <Text style={styles.callTitle}>Tele-MANAS Helpline: 14416</Text>
              <Text style={styles.callSub}>
                24/7 Free Mental Health &amp; Emotional Support (India)
              </Text>
            </View>
          </Pressable>
        </View>
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, padding: 20 },
  topRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  title: { fontSize: 18, fontWeight: "800", color: MILO_COLORS.ink },
  closeBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: MILO_COLORS.glass,
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  body: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16 },
  heading: { fontSize: 25, fontWeight: "800", color: MILO_COLORS.ink },
  desc: { fontSize: 15, color: MILO_COLORS.inkSecondary, textAlign: "center", lineHeight: 22 },
  sosBtn: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    backgroundColor: MILO_COLORS.danger,
    paddingVertical: 17,
    borderRadius: 999,
  },
  sosBtnText: { color: "#FFFFFF", fontSize: 16, fontWeight: "800" },
  callCard: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "rgba(45,212,191,0.12)",
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorderBright,
  },
  helplineCard: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: MILO_COLORS.glass,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorder,
  },
  callTitle: { fontSize: 15, fontWeight: "700", color: MILO_COLORS.ink },
  callSub: { fontSize: 13, color: MILO_COLORS.inkMuted, marginTop: 2 },
});
