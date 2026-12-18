import React, { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { BarChart } from "react-native-gifted-charts";
import { ArrowRight, Check, ChevronLeft, Minus, Plus, TrendingUp } from "lucide-react-native";
import Svg, { Line, Path } from "react-native-svg";
import { MiloOrb } from "../../src/components/MiloOrb";
import { MoodGlyph, type MoodOption } from "../../src/components/MoodGlyph";
import { WellbeingRing } from "../../src/components/WellbeingRing";
import { useMilo } from "../../src/context/MiloContext";
import {
  miloApi,
  type CheckinRecord,
  type WellbeingSnapshot,
} from "../../src/lib/api";
import { MILO_COLORS } from "../../src/theme/tokens";

const MOOD_CARDS: Array<{
  mood: MoodOption;
  bg: string;
  border: string;
}> = [
  { mood: "Great", bg: "rgba(46, 229, 181, 0.12)", border: "rgba(46, 229, 181, 0.25)" },
  { mood: "Good", bg: "rgba(45, 212, 191, 0.08)", border: "rgba(45, 212, 191, 0.2)" },
  { mood: "Okay", bg: "rgba(229, 193, 123, 0.1)", border: "rgba(229, 193, 123, 0.24)" },
  { mood: "Not well", bg: "rgba(244, 114, 182, 0.1)", border: "rgba(244, 114, 182, 0.22)" },
  { mood: "Need support", bg: "rgba(251, 146, 60, 0.12)", border: "rgba(251, 146, 60, 0.26)" },
];

const SLEEP_QUALITY: Array<"Restful" | "Fair" | "Restless"> = [
  "Restful",
  "Fair",
  "Restless",
];

function HistoryPreviewCurve() {
  return (
    <View style={styles.previewCurveBox}>
      <Svg width={104} height={54} viewBox="0 0 110 56" fill="none">
        <Line x1="28" y1="6" x2="28" y2="50" stroke="rgba(255,255,255,0.07)" />
        <Line x1="56" y1="6" x2="56" y2="50" stroke="rgba(255,255,255,0.07)" />
        <Line x1="84" y1="6" x2="84" y2="50" stroke="rgba(255,255,255,0.07)" />
        <Line x1="6" y1="28" x2="104" y2="28" stroke="rgba(255,255,255,0.07)" />
        <Path
          d="M6 38 C28 18 48 18 68 32 C84 42 96 26 104 14"
          stroke="rgba(46, 229, 181, 0.6)"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </Svg>
    </View>
  );
}

export default function CheckinScreen() {
  const { senior, language, setOrbState } = useMilo();
  const isKn = language === "kn";
  const moodLabel = (m: MoodOption) =>
    isKn
      ? {
          Great: "ತುಂಬಾ ಚೆನ್ನಾಗಿ",
          Good: "ಚೆನ್ನಾಗಿ",
          Okay: "ಪರವಾಗಿಲ್ಲ",
          "Not well": "ಸರಿ ಇಲ್ಲ",
          "Need support": "ಬೆಂಬಲ ಬೇಕು",
        }[m]
      : m;
  const qualLabel = (q: "Restful" | "Fair" | "Restless") =>
    isKn ? { Restful: "ಶಾಂತ", Fair: "ಸಾಧಾರಣ", Restless: "ಅಶಾಂತ" }[q] : q;
  const [step, setStep] = useState<1 | 2>(1);
  const [mood, setMood] = useState<MoodOption>("Great");
  const [sleepHours, setSleepHours] = useState(7.5);
  const [sleepQuality, setSleepQuality] = useState<"Restful" | "Fair" | "Restless">("Restful");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [latestSnapshot, setLatestSnapshot] = useState<WellbeingSnapshot | null>(null);
  const [checkins, setCheckins] = useState<CheckinRecord[]>([]);

  const loadWellbeing = useCallback(async () => {
    if (!senior) return;
    try {
      const [snaps, history] = await Promise.all([
        miloApi.getWellbeingSnapshots(senior.id),
        miloApi.getCheckins(senior.id),
      ]);
      setLatestSnapshot(snaps[0] || null);
      setCheckins(history);
    } catch {
      // ignore offline
    }
  }, [senior]);

  useEffect(() => {
    void loadWellbeing();
  }, [loadWellbeing]);

  const submitCheckin = async () => {
    if (!senior || submitting) return;
    setSubmitting(true);
    try {
      const res = await miloApi.submitCheckin({
        senior_id: senior.id,
        mood,
        sleep_hours: sleepHours,
        sleep_quality: sleepQuality,
        notes: notes.trim() || undefined,
      });
      setLatestSnapshot(res.wellbeing);
      setNotes("");
      setStep(1);
      setOrbState(res.orb_expression, res.milo_response, true);
      await loadWellbeing();
    } catch (err) {
      Alert.alert("Check-in Error", err instanceof Error ? err.message : "Could not save check-in.");
    } finally {
      setSubmitting(false);
    }
  };

  const chartData = checkins
    .slice(0, 7)
    .reverse()
    .map((c) => ({
      value: c.mood_score * 20,
      label: new Date(c.created_at).toLocaleDateString(undefined, { weekday: "short" }),
      frontColor:
        c.mood_score >= 4
          ? MILO_COLORS.tealGlow
          : c.mood_score === 3
            ? MILO_COLORS.goldGlow
            : MILO_COLORS.dangerGlow,
    }));

  return (
    <LinearGradient colors={["#070B0E", "#0A161A", "#070B0E"]} style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.progressRow}>
          <View style={[styles.seg, styles.segActive]} />
          <View style={[styles.seg, step === 2 && styles.segActive]} />
        </View>

        <View style={styles.guideHeader}>
          <MiloOrb expression={step === 1 ? "laugh" : "calm"} size={74} />
          <View style={styles.dialogueBox}>
            <Text style={styles.dialogueHeading}>
              {isKn
                ? step === 1
                  ? "ಇಂದಿನ ಚೆಕ್-ಇನ್ ಮಾಡೋಣ."
                  : "ಇನ್ನೇನು ಮುಗಿಯಿತು."
                : step === 1
                  ? "Let's check in."
                  : "Almost done."}
            </Text>
            <Text style={styles.dialogueSub}>
              {isKn
                ? step === 1
                  ? `${senior?.preferred_name || "ಸ್ನೇಹಿತರೆ"}, ಇಂದು ನಿಮಗೆ ಹೇಗೆ ಅನಿಸುತ್ತಿದೆ?`
                  : "ಕಳೆದ ರಾತ್ರಿ ನಿಮ್ಮ ನಿದ್ದೆ ಹೇಗಿತ್ತು?"
                : step === 1
                  ? `How are you feeling today, ${senior?.preferred_name || "Friend"}?`
                  : "How restful was your sleep last night?"}
            </Text>
          </View>
        </View>

        {step === 1 ? (
          <View style={styles.stepPanel}>
            <View style={styles.moodRow}>
              {MOOD_CARDS.slice(0, 3).map((item) => {
                const active = mood === item.mood;
                return (
                  <Pressable
                    key={item.mood}
                    onPress={() => setMood(item.mood)}
                    style={[
                      styles.moodCard,
                      { backgroundColor: item.bg, borderColor: item.border },
                      active && styles.moodCardActive,
                    ]}
                  >
                    {active && (
                      <View style={styles.checkBadge}>
                        <Check size={11} color="#070B0E" strokeWidth={3} />
                      </View>
                    )}
                    <MoodGlyph mood={item.mood} size={40} />
                    <Text style={[styles.moodLabel, active && styles.moodLabelActive]}>
                      {moodLabel(item.mood)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.moodRowBottom}>
              {MOOD_CARDS.slice(3).map((item) => {
                const active = mood === item.mood;
                return (
                  <Pressable
                    key={item.mood}
                    onPress={() => setMood(item.mood)}
                    style={[
                      styles.moodCardHalf,
                      { backgroundColor: item.bg, borderColor: item.border },
                      active && styles.moodCardActive,
                    ]}
                  >
                    {active && (
                      <View style={styles.checkBadge}>
                        <Check size={11} color="#070B0E" strokeWidth={3} />
                      </View>
                    )}
                    <MoodGlyph mood={item.mood} size={40} />
                    <Text style={[styles.moodLabel, active && styles.moodLabelActive]}>
                      {moodLabel(item.mood)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Pressable onPress={() => setStep(2)} style={styles.primaryPill}>
              <Text style={styles.primaryPillText}>{isKn ? "ಮುಂದೆ" : "Next"}</Text>
              <ArrowRight size={18} color="#070B0E" />
            </Pressable>
          </View>
        ) : (
          <View style={styles.stepPanel}>
            <View style={styles.sleepCard}>
              <Text style={styles.sectionLabel}>
                {isKn ? "ನಿದ್ದೆಯ ಅವಧಿ" : "SLEEP DURATION"}
              </Text>
              <View style={styles.stepperRow}>
                <Pressable
                  onPress={() => setSleepHours((h) => Math.max(2, Number((h - 0.5).toFixed(1))))}
                  style={styles.stepCircle}
                >
                  <Minus size={20} color={MILO_COLORS.tealGlow} />
                </Pressable>
                <View style={{ alignItems: "center" }}>
                  <Text style={styles.hoursNum}>{sleepHours}</Text>
                  <Text style={styles.hoursUnit}>{isKn ? "ಗಂಟೆಗಳು" : "hours"}</Text>
                </View>
                <Pressable
                  onPress={() => setSleepHours((h) => Math.min(13, Number((h + 0.5).toFixed(1))))}
                  style={styles.stepCircle}
                >
                  <Plus size={20} color={MILO_COLORS.tealGlow} />
                </Pressable>
              </View>

              <Text style={[styles.sectionLabel, { marginTop: 4 }]}>
                {isKn ? "ನಿದ್ದೆಯ ಗುಣಮಟ್ಟ" : "SLEEP QUALITY"}
              </Text>
              <View style={styles.qualRow}>
                {SLEEP_QUALITY.map((q) => {
                  const active = sleepQuality === q;
                  return (
                    <Pressable
                      key={q}
                      onPress={() => setSleepQuality(q)}
                      style={[styles.qualPill, active && styles.qualPillActive]}
                    >
                      <Text style={[styles.qualText, active && { color: "#070B0E" }]}>
                        {qualLabel(q)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <TextInput
                value={notes}
                onChangeText={setNotes}
                placeholder={isKn ? "ನಿಮ್ಮ ಬೆಳಗಿನ ಬಗ್ಗೆ ಟಿಪ್ಪಣಿ (ಐಚ್ಛಿಕ)..." : "Optional note about your morning..."}
                placeholderTextColor={MILO_COLORS.inkMuted}
                style={styles.noteInput}
              />
            </View>

            <View style={styles.actionRow}>
              <Pressable onPress={() => setStep(1)} style={styles.backPill}>
                <ChevronLeft size={18} color={MILO_COLORS.ink} />
                <Text style={styles.backPillText}>{isKn ? "ಹಿಂದೆ" : "Back"}</Text>
              </Pressable>
              <Pressable
                onPress={() => void submitCheckin()}
                disabled={submitting}
                style={[styles.primaryPill, { flex: 1 }]}
              >
                <Text style={styles.primaryPillText}>
                  {submitting
                    ? isKn
                      ? "ಉಳಿಸಲಾಗುತ್ತಿದೆ..."
                      : "Saving..."
                    : isKn
                      ? "ಚೆಕ್-ಇನ್ ಉಳಿಸಿ"
                      : "Save Check-in"}
                </Text>
              </Pressable>
            </View>
          </View>
        )}

        {latestSnapshot && (
          <View style={styles.insightBox}>
            <WellbeingRing
              score={latestSnapshot.composite_score}
              level={latestSnapshot.level}
              size={68}
            />
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={styles.insightTitle}>
                {isKn ? "ಕ್ಷೇಮ ಸೂಚ್ಯಂಕ" : "Wellbeing Index"} · {latestSnapshot.level}
              </Text>
              <Text style={styles.insightBody}>{latestSnapshot.explanation}</Text>
              <Text style={styles.disclaimer}>{latestSnapshot.disclaimer}</Text>
            </View>
          </View>
        )}

        {/* Check-in History Card */}
        <View style={styles.chartCard}>
          {chartData.length === 0 ? (
            <View style={styles.emptyChartRow}>
              <View style={{ flex: 1, gap: 4 }}>
                <View style={styles.chartHeader}>
                  <TrendingUp size={16} color={MILO_COLORS.tealGlow} />
                  <Text style={styles.chartTitle}>
                    {isKn ? "ಚೆಕ್-ಇನ್ ಇತಿಹಾಸ" : "Check-in History"}
                  </Text>
                </View>
                <Text style={styles.emptyChart}>
                  {isKn
                    ? "ನಿಮ್ಮ ಮೊದಲ ಚೆಕ್-ಇನ್ ನಂತರ ಮನಸ್ಥಿತಿ ಗ್ರಾಫ್ ಇಲ್ಲಿ ಕಾಣಿಸುತ್ತದೆ."
                    : "Your mood chart appears automatically after your first check-in."}
                </Text>
              </View>
              <HistoryPreviewCurve />
            </View>
          ) : (
            <>
              <View style={styles.chartHeader}>
                <TrendingUp size={16} color={MILO_COLORS.tealGlow} />
                <Text style={styles.chartTitle}>
                  {isKn ? "ಚೆಕ್-ಇನ್ ಇತಿಹಾಸ" : "Check-in History"}
                </Text>
              </View>
              <View style={{ paddingTop: 10 }}>
                <BarChart
                  data={chartData}
                  barWidth={26}
                  spacing={18}
                  roundedTop
                  noOfSections={4}
                  maxValue={100}
                  yAxisThickness={0}
                  yAxisTextStyle={{ color: MILO_COLORS.inkMuted, fontSize: 11 }}
                  xAxisLabelTextStyle={{ color: MILO_COLORS.inkMuted, fontSize: 11 }}
                  xAxisThickness={1}
                  xAxisColor={MILO_COLORS.glassBorder}
                  rulesColor="rgba(255,255,255,0.08)"
                  height={140}
                />
              </View>
            </>
          )}
        </View>
      </ScrollView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 204, gap: 16 },
  progressRow: { flexDirection: "row", gap: 8 },
  seg: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.12)",
  },
  segActive: { backgroundColor: MILO_COLORS.tealGlow },
  guideHeader: { flexDirection: "row", alignItems: "center", gap: 10 },
  dialogueBox: {
    flex: 1,
    backgroundColor: MILO_COLORS.glass,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorder,
    gap: 2,
  },
  dialogueHeading: { fontSize: 17, fontWeight: "800", color: MILO_COLORS.ink },
  dialogueSub: { fontSize: 14, lineHeight: 20, color: MILO_COLORS.inkSecondary },
  stepPanel: { gap: 12 },
  moodRow: { flexDirection: "row", gap: 10 },
  moodRowBottom: { flexDirection: "row", gap: 10 },
  moodCard: {
    flex: 1,
    minHeight: 100,
    borderRadius: 20,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
    borderWidth: 1,
  },
  moodCardHalf: {
    flex: 1,
    minHeight: 96,
    borderRadius: 20,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
    borderWidth: 1,
  },
  moodCardActive: {
    borderColor: MILO_COLORS.tealGlow,
    borderWidth: 1.8,
  },
  checkBadge: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: MILO_COLORS.tealGlow,
    alignItems: "center",
    justifyContent: "center",
  },
  moodLabel: { fontSize: 13.5, fontWeight: "700", color: MILO_COLORS.ink },
  moodLabelActive: { color: MILO_COLORS.tealGlow },
  primaryPill: {
    minHeight: 54,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: MILO_COLORS.tealGlow,
    paddingVertical: 15,
    borderRadius: 999,
    shadowColor: MILO_COLORS.tealGlow,
    shadowOpacity: 0.28,
    shadowRadius: 14,
    elevation: 5,
  },
  primaryPillText: { color: "#070B0E", fontSize: 16, fontWeight: "800" },
  sleepCard: {
    backgroundColor: MILO_COLORS.glass,
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorder,
    gap: 12,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.8,
    color: MILO_COLORS.inkMuted,
  },
  stepperRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "rgba(255,255,255,0.03)",
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorder,
  },
  stepCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: MILO_COLORS.glassElevated,
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  hoursNum: { fontSize: 28, fontWeight: "800", color: MILO_COLORS.tealGlow, lineHeight: 32 },
  hoursUnit: { fontSize: 12, fontWeight: "600", color: MILO_COLORS.inkMuted },
  qualRow: { flexDirection: "row", gap: 8 },
  qualPill: {
    flex: 1,
    minHeight: 46,
    justifyContent: "center",
    borderRadius: 999,
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorder,
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.28)",
  },
  qualPillActive: {
    backgroundColor: MILO_COLORS.tealGlow,
    borderColor: MILO_COLORS.tealGlow,
  },
  qualText: { fontSize: 13.5, fontWeight: "700", color: MILO_COLORS.inkSecondary },
  noteInput: {
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorder,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: MILO_COLORS.ink,
    backgroundColor: "rgba(0,0,0,0.28)",
  },
  actionRow: { flexDirection: "row", gap: 10 },
  backPill: {
    minHeight: 54,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 18,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorder,
    backgroundColor: MILO_COLORS.glass,
  },
  backPillText: { fontSize: 14, fontWeight: "700", color: MILO_COLORS.ink },
  insightBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    backgroundColor: MILO_COLORS.glass,
    borderRadius: 22,
    padding: 16,
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorderBright,
  },
  insightTitle: { fontSize: 15, fontWeight: "800", color: MILO_COLORS.ink },
  insightBody: { fontSize: 12.5, lineHeight: 18, color: MILO_COLORS.inkSecondary },
  disclaimer: { fontSize: 11, fontWeight: "600", color: MILO_COLORS.inkMuted, marginTop: 2 },
  chartCard: {
    backgroundColor: MILO_COLORS.glass,
    borderRadius: 22,
    padding: 16,
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorder,
    gap: 8,
  },
  emptyChartRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  chartHeader: { flexDirection: "row", alignItems: "center", gap: 7 },
  chartTitle: { fontSize: 15, fontWeight: "700", color: MILO_COLORS.ink },
  emptyChart: { fontSize: 12.5, color: MILO_COLORS.inkMuted, lineHeight: 18 },
  previewCurveBox: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorder,
    backgroundColor: "rgba(0,0,0,0.22)",
    padding: 4,
  },
});
