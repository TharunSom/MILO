import React, { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { ArrowRight } from "lucide-react-native";
import { HarmonicOrbStage } from "../src/components/HarmonicOrbStage";
import { MiloBrandMark } from "../src/components/MiloBrandMark";
import { MiloOrb } from "../src/components/MiloOrb";
import { useMilo } from "../src/context/MiloContext";
import {
  clearApiBaseUrl,
  getApiBaseUrl,
  getAutoDetectedApiUrl,
  isExpoTunnelHost,
  miloApi,
  setApiBaseUrl,
  showAppAlert,
  testServerHealth,
} from "../src/lib/api";
import { unlockBrowserAudio } from "../src/lib/audio";
import { MILO_COLORS, MILO_TYPE } from "../src/theme/tokens";

export default function OnboardingScreen() {
  const router = useRouter();
  const { selectOrCreateSenior } = useMilo();

  const [step, setStep] = useState<1 | 2>(1);
  const [fullName, setFullName] = useState("");
  const [preferredName, setPreferredName] = useState("");
  const [age, setAge] = useState("");
  const [city, setCity] = useState("");
  const [language, setLanguage] = useState<"en" | "kn">("en");
  const [emergencyName, setEmergencyName] = useState("");
  const [emergencyPhone, setEmergencyPhone] = useState("");
  const [serverUrl, setServerUrl] = useState("");
  const [testingConn, setTestingConn] = useState(false);
  const [connStatus, setConnStatus] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showServerConfig, setShowServerConfig] = useState(Platform.OS !== "web");
  const [submitting, setSubmitting] = useState(false);

  const openSetup = async () => {
    unlockBrowserAudio();
    const autoUrl = getAutoDetectedApiUrl();
    const current = autoUrl || (await getApiBaseUrl());
    setServerUrl(current);
    setConnStatus(
      autoUrl
        ? autoUrl.startsWith("https://")
          ? `Connected automatically: ${autoUrl}`
          : `Auto-detected URL: ${autoUrl}`
        : isExpoTunnelHost()
          ? "Expo Tunnel detected — check backend port 8000 is running on the laptop."
          : null
    );
    setStep(2);
  };

  const handleTestServer = async () => {
    const target = serverUrl.trim() || getAutoDetectedApiUrl() || (await getApiBaseUrl());
    setTestingConn(true);
    setConnStatus("Checking connection...");
    try {
      await testServerHealth(target);
      setServerUrl(target);
      setConnStatus(`Connected cleanly to ${target}`);
    } catch (err) {
      setConnStatus(err instanceof Error ? err.message : "Could not reach backend server.");
    } finally {
      setTestingConn(false);
    }
  };

  const handleCreate = async () => {
    unlockBrowserAudio();
    setErrorMsg(null);
    if (!fullName.trim()) {
      const msg = "Please share your name so MILO can greet you personally.";
      setErrorMsg(msg);
      showAppAlert("Name Required", msg);
      return;
    }
    setSubmitting(true);
    const trimmedUrl = serverUrl.trim().replace(/\/$/, "");
    const previousUrl = await getApiBaseUrl();
    const autoUrl = getAutoDetectedApiUrl();
    try {
      if (trimmedUrl && trimmedUrl !== autoUrl) {
        await setApiBaseUrl(trimmedUrl);
      } else {
        await clearApiBaseUrl();
      }
      const created = await miloApi.createSenior({
        full_name: fullName.trim(),
        preferred_name: preferredName.trim() || fullName.trim().split(" ")[0],
        age: age ? Number(age) : undefined,
        preferred_language: language,
        response_length: "balanced",
        city: city.trim() || undefined,
        emergency_contact_name: emergencyName.trim() || undefined,
        emergency_contact_phone: emergencyPhone.trim() || undefined,
      });
      await selectOrCreateSenior(created);
      router.replace("/(tabs)");
    } catch (err) {
      if (previousUrl && previousUrl !== trimmedUrl) {
        await setApiBaseUrl(previousUrl);
      } else if (!autoUrl) {
        await clearApiBaseUrl();
      }
      const errText = err instanceof Error ? err.message : "Backend unreachable.";
      setErrorMsg(errText);
      setShowServerConfig(true);
      showAppAlert("Connection Needed", errText);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <LinearGradient colors={["#050B0C", "#0B1B1D", "#050B0C"]} style={{ flex: 1 }}>
      <SafeAreaView style={{ flex: 1 }}>
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={{ flex: 1 }}
        >
          <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
            <View style={styles.brandCenter}>
              <MiloBrandMark size={38} />
            </View>

            {step === 1 ? (
              <View style={styles.heroStage}>
                <HarmonicOrbStage state="idle" size={160}>
                  <MiloOrb expression="hop" size={136} hopTrigger={1} />
                </HarmonicOrbStage>

                <View style={styles.copyBlock}>
                  <Text style={styles.heroTitle}>Your everyday{"\n"}companion</Text>
                  <Text style={styles.heroPillars}>
                    Talk  ·  Remember  ·  Check-in  ·  Play
                  </Text>
                  <Text style={styles.heroCaption}>
                    Warm voice conversations, joyful humor, personal Memory Lane stories, and
                    gentle family connection.
                  </Text>
                </View>

                <View style={styles.ctaBlock}>
                  <Pressable onPress={() => void openSetup()} style={styles.primaryPill}>
                    <Text style={styles.primaryPillText}>Get Started</Text>
                    <ArrowRight size={19} color="#050B0C" strokeWidth={2.4} />
                  </Pressable>

                  <View style={styles.dotsRow}>
                    <View style={[styles.dot, styles.dotActive]} />
                    <View style={styles.dot} />
                  </View>
                </View>
              </View>
            ) : (
              <View style={styles.formWrap}>
                <View style={styles.formIntro}>
                  <MiloOrb expression="calm" size={64} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.formHeading}>Personalize MILO</Text>
                    <Text style={styles.formSub}>
                      Stored directly in your private PostgreSQL profile.
                    </Text>
                  </View>
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={styles.label}>Full Name</Text>
                  <TextInput
                    value={fullName}
                    onChangeText={setFullName}
                    placeholder="e.g., Appa / Lakshmi Devi"
                    placeholderTextColor={MILO_COLORS.inkMuted}
                    style={styles.input}
                  />
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={styles.label}>Preferred Name</Text>
                  <TextInput
                    value={preferredName}
                    onChangeText={setPreferredName}
                    placeholder="What should Milo call you?"
                    placeholderTextColor={MILO_COLORS.inkMuted}
                    style={styles.input}
                  />
                </View>

                <View style={styles.row2}>
                  <View style={[styles.fieldGroup, { flex: 1 }]}>
                    <Text style={styles.label}>Age</Text>
                    <TextInput
                      value={age}
                      onChangeText={setAge}
                      keyboardType="number-pad"
                      placeholder="72"
                      placeholderTextColor={MILO_COLORS.inkMuted}
                      style={styles.input}
                    />
                  </View>
                  <View style={[styles.fieldGroup, { flex: 1.4 }]}>
                    <Text style={styles.label}>City</Text>
                    <TextInput
                      value={city}
                      onChangeText={setCity}
                      placeholder="Bengaluru"
                      placeholderTextColor={MILO_COLORS.inkMuted}
                      style={styles.input}
                    />
                  </View>
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={styles.label}>Language</Text>
                  <View style={styles.row2}>
                    <Pressable
                      onPress={() => setLanguage("en")}
                      style={[styles.langBtn, language === "en" && styles.langBtnActive]}
                    >
                      <Text
                        style={[
                          styles.langText,
                          language === "en" && styles.langTextActive,
                        ]}
                      >
                        English
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => setLanguage("kn")}
                      style={[styles.langBtn, language === "kn" && styles.langBtnActive]}
                    >
                      <Text
                        style={[
                          styles.langText,
                          language === "kn" && styles.langTextActive,
                        ]}
                      >
                        ಕನ್ನಡ
                      </Text>
                    </Pressable>
                  </View>
                </View>

                <View style={styles.row2}>
                  <View style={[styles.fieldGroup, { flex: 1 }]}>
                    <Text style={styles.label}>Emergency Contact</Text>
                    <TextInput
                      value={emergencyName}
                      onChangeText={setEmergencyName}
                      placeholder="Name"
                      placeholderTextColor={MILO_COLORS.inkMuted}
                      style={styles.input}
                    />
                  </View>
                  <View style={[styles.fieldGroup, { flex: 1 }]}>
                    <Text style={styles.label}>Phone</Text>
                    <TextInput
                      value={emergencyPhone}
                      onChangeText={setEmergencyPhone}
                      keyboardType="phone-pad"
                      placeholder="+91 98..."
                      placeholderTextColor={MILO_COLORS.inkMuted}
                      style={styles.input}
                    />
                  </View>
                </View>

                {showServerConfig ? (
                  <View style={styles.fieldGroup}>
                    <Text style={styles.label}>Backend Server URL</Text>
                    <View style={styles.serverRow}>
                      <TextInput
                        value={serverUrl}
                        onChangeText={setServerUrl}
                        autoCapitalize="none"
                        placeholder="Auto-detected or http://<laptop-ip>:8000"
                        placeholderTextColor={MILO_COLORS.inkMuted}
                        style={[styles.input, { flex: 1 }]}
                      />
                      <Pressable
                        onPress={() => void handleTestServer()}
                        disabled={testingConn}
                        style={styles.testBtn}
                      >
                        <Text style={styles.testBtnText}>
                          {testingConn ? "..." : "Test"}
                        </Text>
                      </Pressable>
                    </View>
                    {connStatus && (
                      <Text style={styles.connHint}>{connStatus}</Text>
                    )}
                  </View>
                ) : (
                  <Pressable onPress={() => setShowServerConfig(true)} style={{ alignSelf: "flex-start" }}>
                    <Text style={styles.advancedToggle}>Server connected automatically · Configure URL</Text>
                  </Pressable>
                )}

                {errorMsg && (
                  <Text style={styles.errorBanner}>{errorMsg}</Text>
                )}

                <Pressable
                  onPress={() => void handleCreate()}
                  disabled={submitting}
                  style={[styles.primaryPill, submitting && { opacity: 0.7 }]}
                >
                  <Text style={styles.primaryPillText}>
                    {submitting ? "Preparing MILO..." : "Enter MILO"}
                  </Text>
                  <ArrowRight size={18} color="#050B0C" />
                </Pressable>
              </View>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flexGrow: 1,
    paddingHorizontal: 22,
    paddingTop: 22,
    paddingBottom: 32,
    justifyContent: "space-between",
  },
  brandCenter: { alignItems: "center" },
  heroStage: {
    flex: 1,
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 16,
    gap: 18,
  },
  copyBlock: { alignItems: "center", gap: 10, paddingHorizontal: 10 },
  heroTitle: {
    ...MILO_TYPE.hero,
    fontSize: 32,
    lineHeight: 38,
    color: MILO_COLORS.ink,
    textAlign: "center",
  },
  heroPillars: {
    fontSize: 13,
    fontWeight: "700",
    color: MILO_COLORS.tealGlow,
    letterSpacing: 0.6,
  },
  heroCaption: {
    fontSize: 14,
    lineHeight: 20,
    color: MILO_COLORS.inkSecondary,
    textAlign: "center",
  },
  ctaBlock: { width: "100%", alignItems: "center", gap: 16 },
  primaryPill: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: MILO_COLORS.tealGlow,
    paddingVertical: 16,
    borderRadius: 999,
    shadowColor: MILO_COLORS.tealGlow,
    shadowOpacity: 0.35,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  primaryPillText: { color: "#050B0C", fontSize: 16, fontWeight: "800" },
  dotsRow: { flexDirection: "row", gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: "rgba(255,255,255,0.22)" },
  dotActive: { width: 22, backgroundColor: MILO_COLORS.tealGlow },
  formWrap: {
    marginTop: 18,
    backgroundColor: MILO_COLORS.glass,
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorder,
    gap: 14,
  },
  formIntro: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 4 },
  formHeading: { fontSize: 18, fontWeight: "700", color: MILO_COLORS.ink },
  formSub: { fontSize: 13, color: MILO_COLORS.inkMuted, marginTop: 2 },
  fieldGroup: { gap: 5 },
  label: { fontSize: 12, fontWeight: "700", color: MILO_COLORS.inkSecondary },
  input: {
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorder,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: MILO_COLORS.ink,
    backgroundColor: "rgba(0,0,0,0.32)",
  },
  row2: { flexDirection: "row", gap: 10 },
  langBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorder,
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.25)",
  },
  langBtnActive: {
    borderColor: MILO_COLORS.tealGlow,
    backgroundColor: "rgba(45,212,191,0.16)",
  },
  langText: { fontSize: 14, fontWeight: "700", color: MILO_COLORS.inkSecondary },
  langTextActive: { color: MILO_COLORS.tealGlow },
  serverRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  testBtn: {
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderRadius: 14,
    backgroundColor: "rgba(46, 229, 181, 0.14)",
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorderBright,
    alignItems: "center",
    justifyContent: "center",
  },
  testBtnText: { fontSize: 13, fontWeight: "800", color: MILO_COLORS.tealGlow },
  connHint: { fontSize: 11.5, lineHeight: 16, color: MILO_COLORS.inkSecondary, marginTop: 2 },
  advancedToggle: { fontSize: 12, color: MILO_COLORS.inkMuted, textDecorationLine: "underline" },
  errorBanner: {
    fontSize: 13,
    lineHeight: 18,
    color: "#FCA5A5",
    backgroundColor: "rgba(239, 68, 68, 0.12)",
    borderWidth: 1,
    borderColor: "rgba(239, 68, 68, 0.35)",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
});
