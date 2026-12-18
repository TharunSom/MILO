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
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { BookOpen, CheckCircle2, ChevronLeft, Headphones, Play, Plus, Trash2 } from "lucide-react-native";
import { MiloOrb } from "../src/components/MiloOrb";
import { FloatingMiloGuide } from "../src/components/FloatingMiloGuide";
import { useMilo } from "../src/context/MiloContext";
import { miloApi, type ReminderItem } from "../src/lib/api";
import { MILO_COLORS } from "../src/theme/tokens";

const SLEEP_SCRIPTS = [
  {
    title: "Guided Evening Calm Breathing",
    duration: "2 min",
    script:
      "Take a slow, gentle breath in... hold softly... and breathe out slowly. You are safe, peaceful, and resting comfortably tonight.",
  },
  {
    title: "Quiet Garden Rain Story",
    duration: "3 min",
    script:
      "Imagine warm gentle rain tapping softly on green jasmine leaves outside your window, bringing cool fresh air and deep restful sleep.",
  },
];

const BOOK_IDEAS = [
  {
    title: "Malgudi Days — R.K. Narayan",
    note: "Warm, gentle short stories full of humor and nostalgia.",
  },
  {
    title: "Grandma's Bag of Stories — Sudha Murty",
    note: "Heartwarming tales ideal for cozy afternoon reading.",
  },
];

export default function RelaxAndRemindersScreen() {
  const router = useRouter();
  const { senior, speakCurrentSpeech } = useMilo();
  const [reminders, setReminders] = useState<ReminderItem[]>([]);
  const [category, setCategory] = useState<"medicine" | "water" | "walk" | "family_call">("medicine");
  const [title, setTitle] = useState("");
  const [time, setTime] = useState("08:30");

  const loadReminders = useCallback(async () => {
    if (!senior) return;
    try {
      setReminders(await miloApi.listReminders(senior.id));
    } catch {
      // ignore offline
    }
  }, [senior]);

  useEffect(() => {
    void loadReminders();
  }, [loadReminders]);

  const addReminder = async () => {
    if (!senior || !title.trim()) {
      Alert.alert("Reminder Title", "Please enter a reminder title.");
      return;
    }
    if (!/^\d{2}:\d{2}$/.test(time.trim())) {
      Alert.alert("Time Format", "Use HH:MM format, e.g. 08:30 or 18:00.");
      return;
    }
    try {
      await miloApi.createReminder({
        senior_id: senior.id,
        category,
        title: title.trim(),
        scheduled_time: time.trim(),
      });
      setTitle("");
      await loadReminders();
    } catch (err) {
      Alert.alert("Error", err instanceof Error ? err.message : "Could not add reminder.");
    }
  };

  return (
    <LinearGradient colors={["#050B0C", "#09171A", "#050B0C"]} style={{ flex: 1 }}>
      <SafeAreaView style={{ flex: 1 }}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} style={styles.backBtn}>
            <ChevronLeft size={20} color={MILO_COLORS.ink} />
          </Pressable>
          <Text style={styles.headerTitle}>Relax, Books &amp; Schedule</Text>
          <MiloOrb expression="calm" size={44} />
        </View>

        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <Text style={styles.groupLabel}>CALMING AUDIO</Text>
          <View style={styles.card}>
            {SLEEP_SCRIPTS.map((item, idx) => (
              <Pressable
                key={item.title}
                onPress={() => void speakCurrentSpeech(item.script)}
                style={[styles.audioRow, idx > 0 && styles.borderTop]}
              >
                <View style={styles.iconCircle}>
                  <Headphones size={18} color={MILO_COLORS.tealGlow} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemTitle}>{item.title}</Text>
                  <Text style={styles.itemSub}>{item.duration} · Narrated softly by Milo</Text>
                </View>
                <View style={styles.playPill}>
                  <Play size={13} color="#050B0C" fill="#050B0C" />
                </View>
              </Pressable>
            ))}
          </View>

          <Text style={styles.groupLabel}>RECOMMENDED READING</Text>
          <View style={styles.card}>
            {BOOK_IDEAS.map((book, idx) => (
              <View key={book.title} style={[styles.bookRow, idx > 0 && styles.borderTop]}>
                <BookOpen size={18} color={MILO_COLORS.goldGlow} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemTitle}>{book.title}</Text>
                  <Text style={styles.itemSub}>{book.note}</Text>
                </View>
              </View>
            ))}
          </View>

          <Text style={styles.groupLabel}>MEDICINE, WATER &amp; WALK REMINDERS</Text>
          <View style={[styles.card, { padding: 16, gap: 12 }]}>
            <View style={styles.catRow}>
              {(["medicine", "water", "walk", "family_call"] as const).map((cat) => (
                <Pressable
                  key={cat}
                  onPress={() => setCategory(cat)}
                  style={[styles.catPill, category === cat && styles.catPillActive]}
                >
                  <Text style={[styles.catText, category === cat && { color: "#050B0C" }]}>
                    {cat.replace("_", " ")}
                  </Text>
                </Pressable>
              ))}
            </View>

            <View style={styles.addRow}>
              <TextInput
                value={title}
                onChangeText={setTitle}
                placeholder="e.g., Evening Walk or Vitamin D"
                placeholderTextColor={MILO_COLORS.inkMuted}
                style={[styles.input, { flex: 1 }]}
              />
              <TextInput
                value={time}
                onChangeText={setTime}
                placeholder="08:30"
                placeholderTextColor={MILO_COLORS.inkMuted}
                style={[styles.input, { width: 78, textAlign: "center" }]}
              />
              <Pressable onPress={() => void addReminder()} style={styles.plusBtn}>
                <Plus size={20} color="#050B0C" />
              </Pressable>
            </View>

            {reminders.map((rem) => (
              <View key={rem.id} style={styles.remRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemTitle}>{rem.title}</Text>
                  <Text style={styles.itemSub}>
                    {rem.scheduled_time} · {rem.category.replace("_", " ")}
                  </Text>
                </View>
                <Pressable
                  onPress={async () => {
                    await miloApi.completeReminder(rem.id);
                    await loadReminders();
                  }}
                >
                  <CheckCircle2 size={20} color={MILO_COLORS.tealGlow} />
                </Pressable>
                <Pressable
                  onPress={async () => {
                    await miloApi.deleteReminder(rem.id);
                    await loadReminders();
                  }}
                >
                  <Trash2 size={18} color={MILO_COLORS.dangerGlow} />
                </Pressable>
              </View>
            ))}
          </View>
        </ScrollView>
        <View style={styles.floatingWrap} pointerEvents="box-none">
          <FloatingMiloGuide />
        </View>
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: MILO_COLORS.glass,
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: { fontSize: 17, fontWeight: "700", color: MILO_COLORS.ink },
  content: { paddingHorizontal: 18, gap: 10, paddingBottom: 150 },
  floatingWrap: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 6,
  },
  groupLabel: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.9,
    color: MILO_COLORS.inkMuted,
    marginTop: 8,
    marginLeft: 4,
  },
  card: {
    backgroundColor: MILO_COLORS.glass,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorder,
    overflow: "hidden",
  },
  borderTop: { borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.08)" },
  audioRow: { flexDirection: "row", alignItems: "center", gap: 12, padding: 15 },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "rgba(45,212,191,0.14)",
    alignItems: "center",
    justifyContent: "center",
  },
  bookRow: { flexDirection: "row", alignItems: "center", gap: 12, padding: 15 },
  itemTitle: { fontSize: 14, fontWeight: "700", color: MILO_COLORS.ink },
  itemSub: { fontSize: 12, color: MILO_COLORS.inkMuted, marginTop: 2 },
  playPill: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: MILO_COLORS.tealGlow,
    alignItems: "center",
    justifyContent: "center",
    paddingLeft: 2,
  },
  catRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  catPill: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorder,
    backgroundColor: "rgba(0,0,0,0.28)",
  },
  catPillActive: {
    backgroundColor: MILO_COLORS.tealGlow,
    borderColor: MILO_COLORS.tealGlow,
  },
  catText: { fontSize: 12, fontWeight: "700", color: MILO_COLORS.inkSecondary },
  addRow: { flexDirection: "row", gap: 8, alignItems: "center" },
  input: {
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorder,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: MILO_COLORS.ink,
    backgroundColor: "rgba(0,0,0,0.3)",
  },
  plusBtn: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: MILO_COLORS.tealGlow,
    alignItems: "center",
    justifyContent: "center",
  },
  remRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.08)",
  },
});
