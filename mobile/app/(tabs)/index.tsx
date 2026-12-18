import React, { useCallback, useEffect, useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import {
  Activity,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Clock,
  Footprints,
  Gamepad2,
  Mic,
  Moon,
  Pill,
  Sparkles,
  Users,
} from "lucide-react-native";
import Svg, { Circle, Defs, LinearGradient as SvgGrad, Path, RadialGradient, Rect, Stop } from "react-native-svg";
import { MiloOrb } from "../../src/components/MiloOrb";
import { WellbeingRing } from "../../src/components/WellbeingRing";
import { useMilo } from "../../src/context/MiloContext";
import {
  miloApi,
  type CheckinRecord,
  type MemoryStory,
  type ReminderItem,
  type WellbeingSnapshot,
} from "../../src/lib/api";
import { MILO_COLORS } from "../../src/theme/tokens";

function MiniSoundBars() {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 2.5, height: 14 }}>
      {[6, 12, 8, 14, 7].map((h, i) => (
        <View
          key={i}
          style={{ width: 2.2, height: h, borderRadius: 1, backgroundColor: MILO_COLORS.tealGlow }}
        />
      ))}
    </View>
  );
}

function HeroOrbBackdrop({ children }: { children: React.ReactNode }) {
  return (
    <View style={styles.heroOrbStage}>
      <Svg width={170} height={150} viewBox="0 0 180 150" style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id="hTeal" cx="50%" cy="50%" r="48%">
            <Stop offset="0%" stopColor="#2EE5B5" stopOpacity="0.24" />
            <Stop offset="100%" stopColor="#2EE5B5" stopOpacity="0" />
          </RadialGradient>
          <SvgGrad id="hWave" x1="0" y1="75" x2="180" y2="75" gradientUnits="userSpaceOnUse">
            <Stop offset="0%" stopColor="#2EE5B5" stopOpacity="0.1" />
            <Stop offset="35%" stopColor="#2EE5B5" stopOpacity="0.85" />
            <Stop offset="70%" stopColor="#E5C17B" stopOpacity="0.8" />
            <Stop offset="100%" stopColor="#E5C17B" stopOpacity="0.1" />
          </SvgGrad>
        </Defs>
        <Circle cx="90" cy="75" r="70" fill="url(#hTeal)" />
        <Circle cx="90" cy="75" r="64" stroke="rgba(46,229,181,0.18)" strokeWidth="1" fill="none" />
        <Circle cx="90" cy="75" r="52" stroke="rgba(229,193,123,0.22)" strokeWidth="1" fill="none" />
        <Path
          d="M0 75 C28 75 40 44 68 75 C94 104 106 46 132 75 C150 94 164 75 180 75"
          stroke="url(#hWave)"
          strokeWidth="1.8"
          fill="none"
        />
        <Path
          d="M0 75 C32 75 46 100 74 75 C98 52 110 96 136 75 C156 58 166 75 180 75"
          stroke="url(#hWave)"
          strokeWidth="1.2"
          opacity={0.7}
          fill="none"
        />
      </Svg>
      {children}
    </View>
  );
}

function PuzzleArtwork() {
  return (
    <Svg width={46} height={46} viewBox="0 0 64 64" fill="none">
      <Rect x="10" y="10" width="20" height="20" rx="5" fill="#2EE5B5" opacity={0.55} />
      <Rect x="34" y="10" width="20" height="20" rx="5" fill="#A7F3D0" opacity={0.7} />
      <Rect x="10" y="34" width="20" height="20" rx="5" fill="#34D399" opacity={0.45} />
      <Rect x="34" y="34" width="20" height="20" rx="5" fill="#E5C17B" opacity={0.65} />
    </Svg>
  );
}

function CrescentArtwork() {
  return (
    <Svg width={44} height={44} viewBox="0 0 64 64" fill="none">
      <Path
        d="M38 14C28 16 21 25 23 36C25 45 33 52 43 52C34 55 24 52 18 44C11 34 14 20 25 14C29 12 34 12 38 14Z"
        fill="#A5B4FC"
        opacity={0.85}
      />
      <Circle cx="46" cy="22" r="2.5" fill="#E5C17B" />
      <Circle cx="52" cy="33" r="1.8" fill="#93C5FD" />
    </Svg>
  );
}

export default function HomeScreen() {
  const router = useRouter();
  const {
    senior,
    language,
    orbExpression,
    voiceSpeaking,
    voiceMode,
    walkToScreen,
    askMiloJoke,
    startConversation,
  } = useMilo();
  const isKn = language === "kn";
  const [wellbeing, setWellbeing] = useState<WellbeingSnapshot | null>(null);
  const [latestCheckin, setLatestCheckin] = useState<CheckinRecord | null>(null);
  const [memoriesCount, setMemoriesCount] = useState(0);
  const [puzzleCount, setPuzzleCount] = useState(0);
  const [reminders, setReminders] = useState<ReminderItem[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    if (!senior) return;
    setRefreshing(true);
    try {
      const [snaps, checkins, mems, pStats, rems] = await Promise.all([
        miloApi.getWellbeingSnapshots(senior.id),
        miloApi.getCheckins(senior.id),
        miloApi.listMemories(senior.id),
        miloApi.getPuzzleStats(senior.id),
        miloApi.listReminders(senior.id),
      ]);
      setWellbeing(snaps[0] || null);
      setLatestCheckin(checkins[0] || null);
      setMemoriesCount((mems as MemoryStory[]).length);
      setPuzzleCount(pStats.completed_count);
      setReminders(rems);
    } catch {
      // ignore offline
    } finally {
      setRefreshing(false);
    }
  }, [senior]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const markReminderDone = async (id: string) => {
    try {
      await miloApi.completeReminder(id);
      await loadData();
    } catch {
      // ignore
    }
  };

  const navigateAndWalk = (
    route:
      | "/(tabs)/chat"
      | "/(tabs)/checkin"
      | "/(tabs)/memories"
      | "/(tabs)/puzzles"
      | "/(tabs)/you"
      | "/relax",
    screenKey: string
  ) => {
    void walkToScreen(screenKey);
    router.push(route);
  };

  const hour = new Date().getHours();
  const greeting = isKn
    ? hour < 12
      ? "ಶುಭೋದಯ,"
      : hour < 17
        ? "ಶುಭ ಮಧ್ಯಾಹ್ನ,"
        : "ಶುಭ ಸಂಜೆ,"
    : hour < 12
      ? "Good Morning,"
      : hour < 17
        ? "Good Afternoon,"
        : "Good Evening,";
  const periodLabel = isKn
    ? hour < 12
      ? "ಬೆಳಗಿನ"
      : hour < 17
        ? "ಮಧ್ಯಾಹ್ನದ"
        : "ಸಂಜೆಯ"
    : hour < 12
      ? "Morning"
      : hour < 17
        ? "Afternoon"
        : "Evening";
  const caregivers = (senior as { caregivers?: Array<{ caregiver_name: string }> } | null)?.caregivers || [];

  const levelKn = (lvl: string | null | undefined) => {
    if (!lvl) return "ಸಿದ್ಧ";
    if (lvl === "High") return "ಉತ್ತಮ";
    if (lvl === "Medium") return "ಮಧ್ಯಮ";
    if (lvl === "Low") return "ಕಡಿಮೆ";
    return lvl;
  };
  const moodKn = (m: string | null | undefined) => {
    const map: Record<string, string> = {
      Great: "ತುಂಬಾ ಚೆನ್ನಾಗಿ",
      Good: "ಚೆನ್ನಾಗಿ",
      Okay: "ಪರವಾಗಿಲ್ಲ",
      "Not well": "ಸರಿ ಇಲ್ಲ",
      "Need support": "ಬೆಂಬಲ ಬೇಕು",
    };
    return m ? map[m] || m : "ಗುರುತಿಸಿಲ್ಲ";
  };

  return (
    <LinearGradient colors={["#070B0E", "#0A161A", "#070B0E"]} style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadData()}
            tintColor={MILO_COLORS.tealGlow}
          />
        }
      >
        {/* Asymmetric Hero Card matching reference design */}
        <LinearGradient
          colors={["rgba(255,255,255,0.055)", "rgba(255,255,255,0.025)"]}
          style={styles.heroCard}
        >
          <View style={styles.heroTopRow}>
            <View style={styles.heroLeftCol}>
              <Text style={styles.greetingTitle}>
                {greeting}
                {"\n"}
                {senior?.preferred_name || (isKn ? "ಸ್ನೇಹಿತರೆ" : "Friend")}
              </Text>
              <Text style={styles.greetingSub}>
                {isKn
                  ? "ನಾನು ಮಿಲೋ, ನಿಮ್ಮ ಜೊತೆಗಾರ. ನಿಮಗೆ ಹೇಗೆ ಸಹಾಯ ಮಾಡಲಿ?"
                  : "I'm Milo, your companion. What can I do for you?"}
              </Text>
            </View>

            <HeroOrbBackdrop>
              <MiloOrb
                expression={orbExpression}
                speaking={voiceSpeaking}
                size={90}
                onPress={() => void askMiloJoke()}
              />
            </HeroOrbBackdrop>
          </View>

          <Pressable
            onPress={() => {
              void startConversation({ greet: true, navigateToChat: true });
              void walkToScreen("chat");
            }}
            style={styles.speakPill}
          >
            <Mic size={16} color={MILO_COLORS.ink} />
            <Text style={styles.speakPillText}>
              {isKn
                ? voiceMode === "standby"
                  ? '"ಹೇ ಮಿಲೋ" ಎನ್ನಿ ಅಥವಾ ಒತ್ತಿ ಮಾತನಾಡಿ'
                  : "ಮಿಲೋ ಜೊತೆ ಮಾತನಾಡಲು ಒತ್ತಿ"
                : voiceMode === "standby"
                  ? 'Say "Hey Milo" or Tap to Talk'
                  : "Tap to Speak with Milo"}
            </Text>
            <MiniSoundBars />
          </Pressable>
        </LinearGradient>

        {/* Wellbeing Index Card */}
        <Pressable
          onPress={() => navigateAndWalk("/(tabs)/checkin", "checkin")}
          style={styles.wellbeingCard}
        >
          <WellbeingRing
            score={wellbeing ? wellbeing.composite_score : null}
            level={wellbeing ? wellbeing.level : null}
            size={74}
          />

          <View style={styles.wbMiddle}>
            <View style={styles.wbStatusRow}>
              <Text style={styles.wbOverline}>
                {isKn ? "ಕ್ಷೇಮ ಸೂಚ್ಯಂಕ · " : "Wellbeing Index · "}
              </Text>
              <View style={styles.liveStatusDot} />
              <Text style={[styles.wbOverline, { color: MILO_COLORS.tealGlow }]}>
                {isKn
                  ? levelKn(wellbeing ? wellbeing.level : null)
                  : wellbeing
                    ? wellbeing.level
                    : "Ready"}
              </Text>
            </View>

            <Text style={styles.wbTitle}>
              {isKn
                ? latestCheckin
                  ? "ಇಂದಿನ ಸ್ಥಿತಿ ನವೀಕರಿಸಿ"
                  : "ನಿಮ್ಮ ಮೊದಲ ಚೆಕ್-ಇನ್ ದಾಖಲಿಸಿ"
                : latestCheckin
                  ? "Log today's update"
                  : "Log your first check-in"}
            </Text>
            <Text style={styles.wbHelper}>
              {isKn
                ? "ಮನಸ್ಥಿತಿ, ನಿದ್ದೆ ಮತ್ತು ಚೈತನ್ಯವನ್ನು ದಾಖಲಿಸಲು ಒತ್ತಿ"
                : "Tap to record your mood, sleep & energy"}
            </Text>

            <View style={styles.wbChips}>
              <View style={styles.wbChip}>
                <Sparkles size={11} color={MILO_COLORS.tealGlow} />
                <Text style={styles.wbChipText}>
                  {isKn
                    ? `ಮನಸ್ಥಿತಿ: ${moodKn(latestCheckin?.mood)}`
                    : `Mood: ${latestCheckin ? latestCheckin.mood : "Unset"}`}
                </Text>
              </View>
              <View style={styles.wbChip}>
                <Moon size={11} color="#A5B4FC" />
                <Text style={styles.wbChipText}>
                  {isKn ? "ನಿದ್ದೆ: " : "Sleep: "}
                  {latestCheckin ? `${latestCheckin.sleep_hours}h` : "--"}
                </Text>
              </View>
            </View>
          </View>

          <View style={styles.checkinBtn}>
            <Text style={styles.checkinBtnText}>{isKn ? "ಚೆಕ್-ಇನ್" : "Check-In"}</Text>
            <ArrowRight size={13} color="#070B0E" />
          </View>
        </Pressable>

        {/* 2-Column Feature Bento Grid */}
        <View style={styles.bentoGrid}>
          <Pressable
            onPress={() => navigateAndWalk("/(tabs)/memories", "memories")}
            style={styles.bentoItem}
          >
            <LinearGradient
              colors={[MILO_COLORS.plumA, MILO_COLORS.plumB]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.bentoInner}
            >
              <View style={styles.bentoIcon}>
                <BookOpen size={17} color="#E9D5FF" />
              </View>
              <View>
                <Text style={styles.bentoTitle}>{isKn ? "ನೆನಪಿನ ಹಾದಿ" : "Memory Lane"}</Text>
                <Text style={styles.bentoSub}>
                  {isKn ? "ನಿಮ್ಮ ಜೀವನ ಕಥೆಗಳನ್ನು ಉಳಿಸಿ" : "Preserve your life stories"}
                </Text>
                <Text style={styles.bentoStat}>
                  {isKn
                    ? `${memoriesCount} ನೆನಪುಗಳು ಉಳಿಸಲಾಗಿದೆ`
                    : `${memoriesCount} ${memoriesCount === 1 ? "memory saved" : "memories saved"}`}
                </Text>
              </View>
            </LinearGradient>
          </Pressable>

          <Pressable
            onPress={() => navigateAndWalk("/(tabs)/puzzles", "puzzles")}
            style={styles.bentoItem}
          >
            <LinearGradient
              colors={[MILO_COLORS.jadeA, MILO_COLORS.jadeB]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.bentoInner}
            >
              <View style={styles.bentoTopRow}>
                <View style={styles.bentoIcon}>
                  <Gamepad2 size={17} color="#A7F3D0" />
                </View>
                <PuzzleArtwork />
              </View>
              <View>
                <Text style={styles.bentoTitle}>{isKn ? "ಮೆದುಳಿನ ಆಟಗಳು" : "Mind Games"}</Text>
                <Text style={styles.bentoSub}>
                  {isKn ? "ದೈನಂದಿನ ಬುದ್ಧಿಮತ್ತೆ ಒಗಟುಗಳು" : "Daily brain puzzles"}
                </Text>
                <Text style={styles.bentoStat}>
                  {isKn ? `ಆಡಿ · ${puzzleCount} ಬಿಡಿಸಲಾಗಿದೆ` : `Play now · ${puzzleCount} solved`}
                </Text>
              </View>
            </LinearGradient>
          </Pressable>

          <Pressable
            onPress={() => navigateAndWalk("/relax", "relax")}
            style={styles.bentoItem}
          >
            <LinearGradient
              colors={[MILO_COLORS.indigoA, MILO_COLORS.indigoB]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.bentoInner}
            >
              <View style={styles.bentoTopRow}>
                <View style={styles.bentoIcon}>
                  <Moon size={17} color="#C7D2FE" />
                </View>
                <CrescentArtwork />
              </View>
              <View>
                <Text style={styles.bentoTitle}>{isKn ? "ವಿಶ್ರಾಂತಿ & ಕೇಳಿ" : "Relax & Listen"}</Text>
                <Text style={styles.bentoSub}>
                  {isKn ? "ಶಾಂತ ಧ್ವನಿ ಮತ್ತು ಪುಸ್ತಕಗಳು" : "Calming voice & books"}
                </Text>
                <Text style={styles.bentoStat}>
                  {isKn ? "ಯಾವಾಗ ಬೇಕಾದರೂ ಕೇಳಿ" : "Unwind anytime"}
                </Text>
              </View>
            </LinearGradient>
          </Pressable>

          <Pressable
            onPress={() => navigateAndWalk("/(tabs)/you", "you")}
            style={styles.bentoItem}
          >
            <LinearGradient
              colors={[MILO_COLORS.amberA, MILO_COLORS.amberB]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.bentoInner}
            >
              <View style={styles.bentoTopRow}>
                <View style={styles.bentoIcon}>
                  <Users size={17} color="#FED7AA" />
                </View>
                <View style={styles.avatarRingBadge}>
                  <Text style={styles.avatarInitial}>
                    {caregivers[0]?.caregiver_name?.[0]?.toUpperCase() ||
                      senior?.emergency_contact_name?.[0]?.toUpperCase() ||
                      "F"}
                  </Text>
                </View>
              </View>
              <View>
                <Text style={styles.bentoTitle}>{isKn ? "ಕುಟುಂಬ ಸಂಪರ್ಕ" : "Family Connect"}</Text>
                <Text style={styles.bentoSub} numberOfLines={1}>
                  {caregivers.length > 0
                    ? caregivers.map((c) => c.caregiver_name).slice(0, 2).join(" & ")
                    : senior?.emergency_contact_name ||
                      (isKn ? "ಕುಟುಂಬದ ಸಂಪರ್ಕ ಸೇರಿಸಿ" : "Add family contact")}
                </Text>
                <Text style={styles.bentoStat}>
                  {isKn ? `${caregivers.length} ಅನುಮೋದಿತ` : `${caregivers.length} authorized`}
                </Text>
              </View>
            </LinearGradient>
          </Pressable>
        </View>

        {/* Your Schedule Section */}
        <View style={styles.scheduleSection}>
          <View style={styles.scheduleHeader}>
            <Text style={styles.scheduleHeading}>
              {isKn ? `ನಿಮ್ಮ ${periodLabel} ವೇಳಾಪಟ್ಟಿ` : `Your ${periodLabel} Schedule`}
            </Text>
            <Pressable onPress={() => navigateAndWalk("/relax", "relax")}>
              <Text style={styles.scheduleLink}>{isKn ? "ನಿರ್ವಹಿಸಿ →" : "Manage →"}</Text>
            </Pressable>
          </View>

          {reminders.length === 0 ? (
            <Pressable
              onPress={() => navigateAndWalk("/relax", "relax")}
              style={styles.scheduleCard}
            >
              <View style={styles.remIcon}>
                <Clock size={18} color={MILO_COLORS.tealGlow} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.remTitle}>
                  {isKn ? "ಔಷಧಿ, ನೀರು ಮತ್ತು ನಡಿಗೆಯ ಸಮಯ ಸೇರಿಸಿ" : "Add Medicine, Water & Walk Times"}
                </Text>
                <Text style={styles.remSub}>
                  {isKn ? "ದೈನಂದಿನ ಜ್ಞಾಪನೆಗಳನ್ನು ಸೇರಿಸಲು ಒತ್ತಿ" : "Tap to schedule your real daily reminders"}
                </Text>
              </View>
              <ChevronRight size={18} color={MILO_COLORS.inkMuted} />
            </Pressable>
          ) : (
            reminders.map((rem) => {
              const doneToday =
                rem.last_completed_at &&
                new Date(rem.last_completed_at).toDateString() === new Date().toDateString();
              return (
                <View key={rem.id} style={styles.scheduleCard}>
                  <View style={styles.remIcon}>
                    {rem.category === "walk" ? (
                      <Footprints size={17} color={MILO_COLORS.tealGlow} />
                    ) : rem.category === "medicine" ? (
                      <Pill size={17} color={MILO_COLORS.tealGlow} />
                    ) : (
                      <Activity size={17} color={MILO_COLORS.goldGlow} />
                    )}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.remTitle}>
                      {rem.scheduled_time} · {rem.title}
                    </Text>
                    <Text style={styles.remSub}>{rem.category.replace("_", " ")}</Text>
                  </View>
                  <Pressable
                    onPress={() => void markReminderDone(rem.id)}
                    style={[styles.doneChip, doneToday && styles.doneChipActive]}
                  >
                    <CheckCircle2
                      size={14}
                      color={doneToday ? "#070B0E" : MILO_COLORS.tealGlow}
                    />
                    <Text style={[styles.doneText, doneToday && { color: "#070B0E" }]}>
                      {isKn ? (doneToday ? "ಮುಗಿದಿದೆ" : "ಗುರುತಿಸಿ") : doneToday ? "Done" : "Mark"}
                    </Text>
                  </Pressable>
                </View>
              );
            })
          )}
        </View>
      </ScrollView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 204, gap: 14 },
  heroCard: {
    borderRadius: 24,
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorder,
    paddingVertical: 16,
    paddingHorizontal: 16,
    gap: 12,
    overflow: "hidden",
  },
  heroTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  heroLeftCol: { flex: 1, gap: 6 },
  heroOrbStage: {
    width: 150,
    height: 136,
    alignItems: "center",
    justifyContent: "center",
  },
  greetingTitle: {
    fontSize: 26,
    lineHeight: 31,
    fontWeight: "800",
    color: MILO_COLORS.ink,
    letterSpacing: -0.5,
  },
  greetingSub: {
    fontSize: 13,
    lineHeight: 18,
    color: MILO_COLORS.inkSecondary,
  },
  speakPill: {
    alignSelf: "flex-start",
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 999,
    backgroundColor: "rgba(255, 255, 255, 0.085)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.16)",
  },
  speakPillText: { fontSize: 14, fontWeight: "700", color: MILO_COLORS.ink },
  wellbeingCard: {
    borderRadius: 22,
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorder,
    backgroundColor: MILO_COLORS.glass,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  wbMiddle: { flex: 1, gap: 3 },
  wbStatusRow: { flexDirection: "row", alignItems: "center" },
  liveStatusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: MILO_COLORS.tealGlow,
    marginRight: 5,
  },
  wbOverline: { fontSize: 11.5, fontWeight: "700", color: MILO_COLORS.inkSecondary },
  wbTitle: { fontSize: 15, fontWeight: "700", color: MILO_COLORS.ink },
  wbHelper: { fontSize: 12, color: MILO_COLORS.inkMuted, lineHeight: 16 },
  wbChips: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 4 },
  wbChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(255,255,255,0.06)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.07)",
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: 999,
  },
  wbChipText: { fontSize: 11, fontWeight: "600", color: MILO_COLORS.inkSecondary },
  checkinBtn: {
    minHeight: 42,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: MILO_COLORS.tealGlow,
  },
  checkinBtnText: { fontSize: 12.5, fontWeight: "800", color: "#070B0E" },
  bentoGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: 12,
  },
  bentoItem: {
    width: "48%",
    borderRadius: 22,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorder,
  },
  bentoInner: {
    padding: 15,
    minHeight: 146,
    justifyContent: "space-between",
    gap: 10,
  },
  bentoTopRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
  },
  bentoIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: "rgba(255,255,255,0.09)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarRingBadge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(229, 193, 123, 0.2)",
    borderWidth: 1.5,
    borderColor: "rgba(229, 193, 123, 0.55)",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarInitial: { fontSize: 15, fontWeight: "800", color: MILO_COLORS.goldGlow },
  bentoTitle: { fontSize: 16, fontWeight: "700", color: MILO_COLORS.ink },
  bentoSub: { fontSize: 12, color: MILO_COLORS.inkSecondary, marginTop: 2 },
  bentoStat: { fontSize: 12, fontWeight: "600", color: MILO_COLORS.ink, marginTop: 4 },
  scheduleSection: { gap: 10, marginTop: 2 },
  scheduleHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  scheduleHeading: { fontSize: 16, fontWeight: "700", color: MILO_COLORS.ink },
  scheduleLink: { fontSize: 13, fontWeight: "600", color: MILO_COLORS.tealGlow },
  scheduleCard: {
    minHeight: 62,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 18,
    backgroundColor: MILO_COLORS.glass,
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorder,
    padding: 13,
  },
  remIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "rgba(46,229,181,0.14)",
    alignItems: "center",
    justifyContent: "center",
  },
  remTitle: { fontSize: 14, fontWeight: "700", color: MILO_COLORS.ink },
  remSub: { fontSize: 12, color: MILO_COLORS.inkMuted, marginTop: 2 },
  doneChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: "rgba(46, 229, 181, 0.14)",
  },
  doneChipActive: { backgroundColor: MILO_COLORS.tealGlow },
  doneText: { fontSize: 11.5, fontWeight: "700", color: MILO_COLORS.tealGlow },
});
