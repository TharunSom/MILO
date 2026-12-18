import React, { useEffect, useState } from "react";
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Globe, KeyRound, Server, ShieldCheck } from "lucide-react-native";
import { MiloOrb } from "../../src/components/MiloOrb";
import { useMilo } from "../../src/context/MiloContext";
import {
  clearApiBaseUrl,
  getApiBaseUrl,
  getRecommendedDefaultApiUrl,
  miloApi,
  setApiBaseUrl,
  testServerHealth,
  type ConsentSettings,
} from "../../src/lib/api";
import { MILO_COLORS } from "../../src/theme/tokens";

export default function YouSettingsScreen() {
  const { senior, refreshProfile, language, toggleLanguage } = useMilo();
  const [serverUrl, setServerUrl] = useState("");
  const [caregiverName, setCaregiverName] = useState("");
  const [relationship, setRelationship] = useState("Daughter");
  const [caregiverPhone, setCaregiverPhone] = useState("");
  const [lastCode, setLastCode] = useState<string | null>(null);

  useEffect(() => {
    void getApiBaseUrl().then(setServerUrl);
  }, []);

  const updateConsentField = async (key: keyof ConsentSettings, value: boolean) => {
    if (!senior) return;
    try {
      await miloApi.updateConsent(senior.id, { [key]: value });
      await refreshProfile();
    } catch (err) {
      Alert.alert("Update failed", err instanceof Error ? err.message : "Error");
    }
  };

  const updateLength = async (response_length: "short" | "balanced" | "warm_detailed") => {
    if (!senior) return;
    try {
      await miloApi.updateSenior(senior.id, { response_length });
      await refreshProfile();
    } catch {
      // ignore
    }
  };

  const addCaregiver = async () => {
    if (!senior || !caregiverName.trim()) {
      Alert.alert("Name Needed", "Enter your family caregiver's name.");
      return;
    }
    try {
      const link = await miloApi.addCaregiver(senior.id, {
        caregiver_name: caregiverName.trim(),
        relationship_label: relationship.trim() || "Family",
        phone: caregiverPhone.trim() || undefined,
      });
      setLastCode(link.access_code);
      setCaregiverName("");
      setCaregiverPhone("");
      await refreshProfile();
    } catch (err) {
      Alert.alert("Error", err instanceof Error ? err.message : "Could not add caregiver.");
    }
  };

  const saveServer = async () => {
    if (!serverUrl.trim()) return;
    try {
      await testServerHealth(serverUrl);
      await setApiBaseUrl(serverUrl);
      await refreshProfile();
      Alert.alert("Connected", "Backend connection verified and updated.");
    } catch (err) {
      Alert.alert("Connection Failed", err instanceof Error ? err.message : "Backend unreachable.");
    }
  };

  const resetAutoServer = async () => {
    await clearApiBaseUrl();
    const detected = getRecommendedDefaultApiUrl();
    setServerUrl(detected);
    await refreshProfile();
    Alert.alert("Auto-Detect Active", `Using: ${detected}`);
  };

  const consent = senior?.consent;
  const isKn = language === "kn";

  return (
    <LinearGradient colors={["#070B0E", "#0A161A", "#070B0E"]} style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Sleek Profile Card */}
        <View style={styles.profileCard}>
          <MiloOrb expression="calm" size={62} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={styles.name}>
              {senior?.full_name || (isKn ? "ನಿಮ್ಮ ಪ್ರೊಫೈಲ್" : "Your Profile")}
            </Text>
            <View style={styles.metaRow}>
              <View style={styles.onlineDot} />
              <Text style={styles.meta}>
                {senior?.preferred_name || (isKn ? "ಸ್ನೇಹಿತರೆ" : "Friend")} ·{" "}
                {senior?.city || (isKn ? "ಸ್ಥಳ ನೀಡಿಲ್ಲ" : "Location unset")}
              </Text>
            </View>
          </View>
        </View>

        <Text style={styles.groupLabel}>
          {isKn ? "ಸಂಭಾಷಣೆ ಆದ್ಯತೆಗಳು" : "CONVERSATION PREFERENCES"}
        </Text>
        <View style={styles.groupBox}>
          <Pressable onPress={() => void toggleLanguage()} style={styles.langRow}>
            <Globe size={18} color={MILO_COLORS.tealGlow} />
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>{isKn ? "ಭಾಷೆ" : "Language"}</Text>
              <Text style={styles.rowSub}>
                {isKn
                  ? "ಕನ್ನಡ (ಇಂಗ್ಲಿಷ್‌ಗೆ ಬದಲಾಯಿಸಲು ಒತ್ತಿ)"
                  : "English (Tap to switch to Kannada)"}
              </Text>
            </View>
            <View style={styles.langBadge}>
              <Text style={styles.langBadgeText}>{language.toUpperCase()}</Text>
            </View>
          </Pressable>

          <View style={styles.paceBlock}>
            <Text style={styles.rowTitle}>
              {isKn ? "ಮಿಲೋ ಉತ್ತರದ ಶೈಲಿ" : "Milo Response Pace"}
            </Text>
            <View style={styles.segmentedTrack}>
              {(
                [
                  ["short", isKn ? "ಚುಟುಕು" : "Short"],
                  ["balanced", isKn ? "ಸಮತೋಲಿತ" : "Balanced"],
                  ["warm_detailed", isKn ? "ವಿವರ" : "Warm"],
                ] as const
              ).map(([key, label]) => {
                const active = (senior?.response_length || "balanced") === key;
                return (
                  <Pressable
                    key={key}
                    onPress={() => void updateLength(key)}
                    style={[styles.segmentBtn, active && styles.segmentActive]}
                  >
                    <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>

        {consent && (
          <>
            <Text style={styles.groupLabel}>
              {isKn ? "ಕುಟುಂಬ ಅನುಮತಿ & ಗೌಪ್ಯತೆ" : "CAREGIVER CONSENT & PRIVACY"}
            </Text>
            <View style={styles.consentStack}>
              {(
                [
                  [
                    "share_wellbeing_trends",
                    isKn ? "ಕ್ಷೇಮ ಪ್ರವೃತ್ತಿ ಹಂಚಿಕೊಳ್ಳಿ" : "Share Wellbeing Trends",
                  ],
                  [
                    "share_checkin_history",
                    isKn ? "ದೈನಂದಿನ ಚೆಕ್-ಇನ್ ಹಂಚಿಕೊಳ್ಳಿ" : "Share Daily Check-ins",
                  ],
                  [
                    "share_safety_alerts",
                    isKn ? "ಸುರಕ್ಷತೆ & ಎಸ್‌ಒಎಸ್ ಎಚ್ಚರಿಕೆ ಹಂಚಿ" : "Share Safety & SOS Alerts",
                  ],
                  [
                    "share_approved_memories",
                    isKn ? "ಅನುಮೋದಿತ ನೆನಪುಗಳನ್ನು ಹಂಚಿ" : "Share Approved Memories",
                  ],
                ] as const
              ).map(([key, label]) => (
                <View key={key} style={styles.consentCard}>
                  <ShieldCheck size={18} color={MILO_COLORS.tealGlow} />
                  <Text style={[styles.rowTitle, { flex: 1 }]}>{label}</Text>
                  <Switch
                    value={consent[key]}
                    onValueChange={(val) => void updateConsentField(key, val)}
                    trackColor={{ true: MILO_COLORS.tealGlow, false: "#334155" }}
                    thumbColor="#FFFFFF"
                  />
                </View>
              ))}
            </View>
          </>
        )}

        <Text style={styles.groupLabel}>{isKn ? "ಕುಟುಂಬ ಸಂಪರ್ಕ" : "FAMILY CONNECT"}</Text>
        <View style={styles.groupBox}>
          <View style={styles.boxHeader}>
            <KeyRound size={17} color={MILO_COLORS.goldGlow} />
            <Text style={styles.rowTitle}>
              {isKn ? "ಕುಟುಂಬ ಸದಸ್ಯರಿಗೆ ಅನುಮತಿ ನೀಡಿ" : "Authorize Family Caregiver"}
            </Text>
          </View>
          <TextInput
            value={caregiverName}
            onChangeText={setCaregiverName}
            placeholder={isKn ? "ಹೆಸರು" : "Caregiver Name"}
            placeholderTextColor={MILO_COLORS.inkMuted}
            style={styles.input}
          />
          <View style={{ flexDirection: "row", gap: 8 }}>
            <TextInput
              value={relationship}
              onChangeText={setRelationship}
              placeholder={isKn ? "ಸಂಬಂಧ" : "Relationship"}
              placeholderTextColor={MILO_COLORS.inkMuted}
              style={[styles.input, { flex: 1 }]}
            />
            <TextInput
              value={caregiverPhone}
              onChangeText={setCaregiverPhone}
              placeholder={isKn ? "ಫೋನ್" : "Phone"}
              keyboardType="phone-pad"
              placeholderTextColor={MILO_COLORS.inkMuted}
              style={[styles.input, { flex: 1 }]}
            />
          </View>
          <Pressable onPress={() => void addCaregiver()} style={styles.primaryPill}>
            <Text style={styles.primaryText}>
              {isKn ? "ಕುಟುಂಬ ಸದಸ್ಯರನ್ನು ಸೇರಿಸಿ" : "Authorize Caregiver"}
            </Text>
          </Pressable>
          {lastCode && (
            <Text style={styles.codeNote}>
              {isKn ? `ಪ್ರವೇಶ ಕೋಡ್: ${lastCode}` : `Access Code: ${lastCode}`}
            </Text>
          )}
        </View>

        <Text style={styles.groupLabel}>{isKn ? "ಸರ್ವರ್ ಸೆಟ್ಟಿಂಗ್ಸ್" : "PROTOTYPE SERVER"}</Text>
        <View style={styles.groupBox}>
          <View style={styles.boxHeader}>
            <Server size={17} color={MILO_COLORS.inkSecondary} />
            <Text style={styles.rowTitle}>{isKn ? "ಬ್ಯಾಕ್‌ಎಂಡ್ API URL" : "Backend API URL"}</Text>
          </View>
          <TextInput
            value={serverUrl}
            onChangeText={setServerUrl}
            autoCapitalize="none"
            placeholder="Auto-detected or http://<laptop-ip>:8000"
            placeholderTextColor={MILO_COLORS.inkMuted}
            style={styles.input}
          />
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Pressable onPress={() => void saveServer()} style={[styles.secondaryPill, { flex: 1 }]}>
              <Text style={styles.secondaryText}>
                {isKn ? "ಪರೀಕ್ಷಿಸಿ & ಉಳಿಸಿ" : "Test & Save"}
              </Text>
            </Pressable>
            <Pressable onPress={() => void resetAutoServer()} style={[styles.secondaryPill, { flex: 1 }]}>
              <Text style={styles.secondaryText}>
                {isKn ? "ಸ್ವಯಂ ಪತ್ತೆ" : "Auto-Detect"}
              </Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 6, paddingBottom: 204, gap: 12 },
  profileCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    backgroundColor: MILO_COLORS.glass,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorder,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  name: { fontSize: 21, fontWeight: "800", color: MILO_COLORS.ink },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  onlineDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: MILO_COLORS.tealGlow },
  meta: { fontSize: 13.5, color: MILO_COLORS.inkSecondary },
  groupLabel: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
    color: MILO_COLORS.inkMuted,
    marginTop: 6,
    marginLeft: 4,
  },
  groupBox: {
    backgroundColor: MILO_COLORS.glass,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorder,
    padding: 16,
    gap: 14,
  },
  langRow: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 12 },
  langBadge: {
    backgroundColor: MILO_COLORS.tealGlow,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
  },
  langBadgeText: { fontSize: 12, fontWeight: "800", color: "#070B0E" },
  paceBlock: { gap: 10 },
  segmentedTrack: {
    flexDirection: "row",
    borderRadius: 999,
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorder,
    backgroundColor: "rgba(0,0,0,0.28)",
    padding: 3,
  },
  segmentBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  segmentActive: { backgroundColor: MILO_COLORS.tealGlow },
  segmentText: { fontSize: 13, fontWeight: "700", color: MILO_COLORS.inkSecondary },
  segmentTextActive: { color: "#070B0E", fontWeight: "800" },
  consentStack: { gap: 10 },
  consentCard: {
    minHeight: 58,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: MILO_COLORS.glass,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorder,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  boxHeader: { flexDirection: "row", alignItems: "center", gap: 8 },
  rowTitle: { fontSize: 15, fontWeight: "600", color: MILO_COLORS.ink },
  rowSub: { fontSize: 12, color: MILO_COLORS.inkMuted, marginTop: 2 },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorder,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    color: MILO_COLORS.ink,
    backgroundColor: "rgba(0,0,0,0.3)",
  },
  primaryPill: {
    minHeight: 50,
    justifyContent: "center",
    backgroundColor: MILO_COLORS.tealGlow,
    borderRadius: 999,
    alignItems: "center",
  },
  primaryText: { color: "#070B0E", fontSize: 14.5, fontWeight: "800" },
  secondaryPill: {
    minHeight: 48,
    justifyContent: "center",
    backgroundColor: "rgba(46,229,181,0.14)",
    borderRadius: 999,
    alignItems: "center",
  },
  secondaryText: { color: MILO_COLORS.tealGlow, fontSize: 14, fontWeight: "700" },
  codeNote: { fontSize: 13, fontWeight: "700", color: MILO_COLORS.goldGlow, textAlign: "center" },
});
