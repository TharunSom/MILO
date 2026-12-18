import React, { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Calendar, Image as ImageIcon, Lock, Play, Plus, Search, Trash2, Users } from "lucide-react-native";
import Svg, { Defs, LinearGradient as SvgGrad, Path, Rect, Stop } from "react-native-svg";
import { useMilo } from "../../src/context/MiloContext";
import { miloApi, type MemoryStory } from "../../src/lib/api";
import { MILO_COLORS } from "../../src/theme/tokens";

const COVER_PALETTES: Array<[string, string]> = [
  ["#291C32", "#140E1A"],
  ["#103430", "#071A18"],
  ["#3B2618", "#1B120C"],
  ["#172347", "#0B1124"],
];

function VintageJournalArtwork() {
  return (
    <Svg width={66} height={76} viewBox="0 0 66 76" fill="none">
      <Defs>
        <SvgGrad id="bookCover" x1="10" y1="8" x2="58" y2="68" gradientUnits="userSpaceOnUse">
          <Stop offset="0%" stopColor="#8B5E34" />
          <Stop offset="100%" stopColor="#4A2E16" />
        </SvgGrad>
        <SvgGrad id="goldTrim" x1="0" y1="0" x2="66" y2="76" gradientUnits="userSpaceOnUse">
          <Stop offset="0%" stopColor="#FDE68A" />
          <Stop offset="100%" stopColor="#C99A49" />
        </SvgGrad>
      </Defs>
      <Rect x="10" y="6" width="48" height="62" rx="8" fill="url(#bookCover)" stroke="url(#goldTrim)" strokeWidth="2" />
      <Rect x="15" y="6" width="5" height="62" fill="#36200E" />
      <Rect x="25" y="18" width="24" height="18" rx="4" fill="#E5C17B" opacity={0.9} />
      <Rect x="28" y="21" width="18" height="12" rx="2" fill="#5A391B" opacity={0.45} />
      <Path d="M24 64V73L29 70L34 73V64" fill="#E5C17B" />
    </Svg>
  );
}

export default function MemoriesScreen() {
  const { senior, language, setOrbState, speakCurrentSpeech } = useMilo();
  const isKn = language === "kn";
  const [stories, setStories] = useState<MemoryStory[]>([]);
  const [filter, setFilter] = useState<"all" | "shared" | "private">("all");
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [storyText, setStoryText] = useState("");
  const [eraTag, setEraTag] = useState("Life Story");
  const [shareWithFamily, setShareWithFamily] = useState(false);

  const loadStories = useCallback(async () => {
    if (!senior) return;
    try {
      const list = await miloApi.listMemories(senior.id);
      setStories(list);
    } catch {
      // ignore offline
    }
  }, [senior]);

  useEffect(() => {
    void loadStories();
  }, [loadStories]);

  const handleSave = async () => {
    if (!senior || !title.trim() || !storyText.trim()) {
      Alert.alert("Missing Details", "Please enter both a story title and your memory.");
      return;
    }
    try {
      await miloApi.createMemory({
        senior_id: senior.id,
        title: title.trim(),
        story_text: storyText.trim(),
        era_or_tag: eraTag.trim() || "Life Story",
        language,
        shared_with_family: shareWithFamily,
      });
      setTitle("");
      setStoryText("");
      setModalOpen(false);
      setOrbState("laugh", "Saved safely to your Memory Lane life-story book.", true);
      await loadStories();
    } catch (err) {
      Alert.alert("Error", err instanceof Error ? err.message : "Could not save story.");
    }
  };

  const toggleShare = async (story: MemoryStory) => {
    try {
      await miloApi.updateMemory(story.id, {
        shared_with_family: !story.shared_with_family,
      });
      await loadStories();
    } catch {
      // ignore
    }
  };

  const removeStory = (story: MemoryStory) => {
    Alert.alert("Remove Memory", `Delete "${story.title}" from Memory Lane?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          await miloApi.deleteMemory(story.id);
          await loadStories();
        },
      },
    ]);
  };

  const visible = stories.filter((s) => {
    if (filter === "shared" && !s.shared_with_family) return false;
    if (filter === "private" && s.shared_with_family) return false;
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      return (
        s.title.toLowerCase().includes(q) ||
        s.story_text.toLowerCase().includes(q) ||
        s.era_or_tag.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <LinearGradient colors={["#070B0E", "#0A161A", "#070B0E"]} style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headerRow}>
          <Text style={styles.screenTitle}>{isKn ? "ನೆನಪಿನ ಹಾದಿ" : "Memory Lane"}</Text>
          <Pressable
            onPress={() => setSearchOpen((v) => !v)}
            style={styles.searchBtn}
            accessibilityLabel="Search memories"
          >
            <Search size={18} color={MILO_COLORS.ink} />
          </Pressable>
        </View>

        {searchOpen && (
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={isKn ? "ಕಥೆಗಳು ಅಥವಾ ಟ್ಯಾಗ್‌ಗಳನ್ನು ಹುಡುಕಿ..." : "Search stories, tags, or chapters..."}
            placeholderTextColor={MILO_COLORS.inkMuted}
            style={styles.searchInput}
          />
        )}

        <View style={styles.filterRow}>
          {(["all", "shared", "private"] as const).map((f) => (
            <Pressable
              key={f}
              onPress={() => setFilter(f)}
              style={[styles.filterPill, filter === f && styles.filterActive]}
            >
              <Text style={[styles.filterText, filter === f && { color: "#070B0E" }]}>
                {isKn
                  ? f === "all"
                    ? "ಎಲ್ಲಾ ಕಥೆಗಳು"
                    : f === "shared"
                      ? "ಹಂಚಿಕೊಂಡವು"
                      : "ಖಾಸಗಿ"
                  : f === "all"
                    ? "All Stories"
                    : f === "shared"
                      ? "Shared"
                      : "Private"}
              </Text>
            </Pressable>
          ))}
        </View>

        {visible.length === 0 ? (
          <>
            {/* Richer Hero Empty-State Card matching reference */}
            <LinearGradient
              colors={["rgba(229, 193, 123, 0.08)", "rgba(255, 255, 255, 0.03)"]}
              style={styles.heroEmptyCard}
            >
              <View style={styles.heroEmptyTop}>
                <VintageJournalArtwork />
                <View style={{ flex: 1, gap: 6 }}>
                  <Text style={styles.emptyTitle}>
                    {isKn ? "ನಿಮ್ಮ ಜೀವನ-ಕಥೆಯ ಪುಸ್ತಕ ಕಾಯುತ್ತಿದೆ" : "Your Life-Story Book Awaits"}
                  </Text>
                  <Text style={styles.emptyBody}>
                    {isKn
                      ? 'ಮಧುರ ನೆನಪನ್ನು ಉಳಿಸಲು "ನೆನಪು ಸೇರಿಸಿ" ಒತ್ತಿ—ಅಥವಾ ಮಿಲೋ ಜೊತೆ ಮಾತನಾಡುವಾಗ ಹಂಚಿಕೊಂಡು ಇಲ್ಲಿ ಉಳಿಸಿ.'
                      : 'Tap "Add a Memory" below to preserve a cherished moment—or share a story while talking to Milo and save it here.'}
                  </Text>
                </View>
              </View>
              <View style={styles.emptyHintStrip}>
                <ImageIcon size={14} color={MILO_COLORS.goldGlow} />
                <Text style={styles.emptyHintText}>
                  {isKn
                    ? "ಧ್ವನಿ ಅಥವಾ ಬರಹದ ಮೂಲಕ ನೆನಪುಗಳನ್ನು ಕಾಪಾಡಿ"
                    : "Preserve memories with voice or written chapters"}
                </Text>
              </View>
            </LinearGradient>

            <Pressable onPress={() => setModalOpen(true)} style={styles.addCta}>
              <Plus size={19} color="#070B0E" strokeWidth={2.5} />
              <Text style={styles.addCtaText}>{isKn ? "ನೆನಪು ಸೇರಿಸಿ" : "Add a Memory"}</Text>
            </Pressable>

            {/* Start Your Story Timeline Guide (zero fake historical entries) */}
            <View style={styles.timelineCard}>
              <Text style={styles.timelineTitle}>
                {isKn ? "ನಿಮ್ಮ ಕಥೆಯನ್ನು ಪ್ರಾರಂಭಿಸಿ" : "Start Your Story"}
              </Text>
              <View style={styles.timelineRow}>
                <View style={styles.timelineRail}>
                  <View style={styles.timelineDot} />
                  <View style={styles.timelineLine} />
                  <View style={styles.timelineDot} />
                </View>
                <View style={{ flex: 1, gap: 10 }}>
                  <Text style={styles.timelineItem}>
                    {isKn ? "ಬಾಲ್ಯ ಮತ್ತು ಕುಟುಂಬದ ಸಿಹಿ ನೆನಪುಗಳು" : "Childhood & family milestones"}
                  </Text>
                  <Text style={styles.timelineItem}>
                    {isKn ? "ಮಿಲೋ ಜೊತೆ ದಾಖಲಿಸಿದ ಮೊದಲ ಕಥೆಗಳು" : "First stories captured with Milo"}
                  </Text>
                </View>
                <View style={styles.privacyCallout}>
                  <Text style={styles.privacyCalloutText}>
                    {isKn
                      ? "ನಿಮ್ಮ ನೆನಪುಗಳು ಖಾಸಗಿಯಾಗಿರುತ್ತವೆ; ನೀವು ಅನುಮತಿಸಿದಾಗ ಮಾತ್ರ ಹಂಚಲಾಗುತ್ತದೆ."
                      : "Your memories stay private and are only shared when you toggle Share."}
                  </Text>
                </View>
              </View>
            </View>
          </>
        ) : (
          <>
            {visible.map((story, idx) => {
              const palette = COVER_PALETTES[idx % COVER_PALETTES.length];
              return (
                <View key={story.id} style={styles.editorialCard}>
                  <LinearGradient
                    colors={palette}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.coverStage}
                  >
                    <View style={styles.coverTopRow}>
                      <View style={styles.eraChip}>
                        <Text style={styles.eraChipText}>{story.era_or_tag}</Text>
                      </View>
                      <Pressable
                        onPress={() => removeStory(story)}
                        hitSlop={10}
                        style={styles.trashBtn}
                      >
                        <Trash2 size={15} color="#CBD5E1" />
                      </Pressable>
                    </View>

                    <View style={styles.coverBottom}>
                      <View style={{ flex: 1, gap: 4 }}>
                        <Text style={styles.storyTitle}>{story.title}</Text>
                        <View style={styles.dateRow}>
                          <Calendar size={13} color={MILO_COLORS.tealGlow} />
                          <Text style={styles.dateText}>
                            {new Date(story.created_at).toLocaleDateString(undefined, {
                              day: "2-digit",
                              month: "short",
                              year: "numeric",
                            })}
                          </Text>
                        </View>
                      </View>

                      <Pressable
                        onPress={() =>
                          void speakCurrentSpeech(`${story.title}. ${story.story_text}`)
                        }
                        style={styles.playCircle}
                        accessibilityLabel="Listen to memory"
                      >
                        <Play size={17} color="#070B0E" fill="#070B0E" />
                      </Pressable>
                    </View>
                  </LinearGradient>

                  <View style={styles.storyBodyWrap}>
                    <Text style={styles.storyText}>{story.story_text}</Text>
                    <View style={styles.shareBar}>
                      <View style={styles.shareLabelGroup}>
                        {story.shared_with_family ? (
                          <Users size={15} color={MILO_COLORS.tealGlow} />
                        ) : (
                          <Lock size={15} color={MILO_COLORS.inkMuted} />
                        )}
                        <Text style={styles.shareLabel}>
                          {isKn
                            ? story.shared_with_family
                              ? "ಕುಟುಂಬದೊಂದಿಗೆ ಹಂಚಲಾಗಿದೆ"
                              : "ನಿಮಗೆ ಮಾತ್ರ ಖಾಸಗಿ"
                            : story.shared_with_family
                              ? "Shared with family"
                              : "Private to you"}
                        </Text>
                      </View>
                      <Switch
                        value={story.shared_with_family}
                        onValueChange={() => void toggleShare(story)}
                        trackColor={{ true: MILO_COLORS.tealGlow, false: "#334155" }}
                        thumbColor="#FFFFFF"
                      />
                    </View>
                  </View>
                </View>
              );
            })}

            <Pressable onPress={() => setModalOpen(true)} style={styles.addCta}>
              <Plus size={19} color="#070B0E" strokeWidth={2.5} />
              <Text style={styles.addCtaText}>{isKn ? "ನೆನಪು ಸೇರಿಸಿ" : "Add a Memory"}</Text>
            </Pressable>
          </>
        )}
      </ScrollView>

      <Modal visible={modalOpen} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              {isKn ? "ನೆನಪಿನ ಹಾದಿಗೆ ಸೇರಿಸಿ" : "Add to Memory Lane"}
            </Text>
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder={isKn ? "ಶೀರ್ಷಿಕೆ (ಉದಾ: ಭಾನುವಾರದ ಮಾವಿನ ಹಣ್ಣಿನ ಕೊಯ್ಲು)" : "Title (e.g., Sunday Mango Harvest)"}
              placeholderTextColor={MILO_COLORS.inkMuted}
              style={styles.input}
            />
            <TextInput
              value={eraTag}
              onChangeText={setEraTag}
              placeholder={isKn ? "ಅಧ್ಯಾಯ ಅಥವಾ ಟ್ಯಾಗ್ (ಉದಾ: ಬಾಲ್ಯ, ಪ್ರವಾಸ, ಕುಟುಂಬ)" : "Chapter or tag (e.g., Childhood, Travel, Family)"}
              placeholderTextColor={MILO_COLORS.inkMuted}
              style={styles.input}
            />
            <TextInput
              value={storyText}
              onChangeText={setStoryText}
              placeholder={isKn ? "ನಿಮ್ಮ ನೆನಪನ್ನು ಬರೆಯಿರಿ..." : "Write your memory..."}
              placeholderTextColor={MILO_COLORS.inkMuted}
              multiline
              numberOfLines={5}
              style={[styles.input, { minHeight: 112, textAlignVertical: "top" }]}
            />
            <View style={styles.shareBar}>
              <Text style={styles.shareLabel}>
                {isKn ? "ಅನುಮೋದಿತ ಕುಟುಂಬದೊಂದಿಗೆ ಹಂಚಿಕೊಳ್ಳಿ" : "Share with authorized family"}
              </Text>
              <Switch
                value={shareWithFamily}
                onValueChange={setShareWithFamily}
                trackColor={{ true: MILO_COLORS.tealGlow, false: "#334155" }}
                thumbColor="#FFFFFF"
              />
            </View>
            <View style={styles.modalActions}>
              <Pressable onPress={() => setModalOpen(false)} style={styles.cancelBtn}>
                <Text style={styles.cancelText}>{isKn ? "ರದ್ದು" : "Cancel"}</Text>
              </Pressable>
              <Pressable onPress={() => void handleSave()} style={styles.saveBtn}>
                <Text style={styles.saveText}>{isKn ? "ಕಥೆ ಉಳಿಸಿ" : "Save Story"}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 6, paddingBottom: 204, gap: 14 },
  headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  screenTitle: { fontSize: 25, fontWeight: "800", color: MILO_COLORS.ink, letterSpacing: -0.4 },
  searchBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: MILO_COLORS.glass,
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  searchInput: {
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorder,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    backgroundColor: MILO_COLORS.glass,
    color: MILO_COLORS.ink,
  },
  filterRow: { flexDirection: "row", gap: 8 },
  filterPill: {
    minHeight: 40,
    justifyContent: "center",
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: MILO_COLORS.glass,
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorder,
  },
  filterActive: {
    backgroundColor: MILO_COLORS.tealGlow,
    borderColor: MILO_COLORS.tealGlow,
  },
  filterText: { fontSize: 13, fontWeight: "700", color: MILO_COLORS.inkSecondary },
  heroEmptyCard: {
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorder,
    gap: 14,
  },
  heroEmptyTop: { flexDirection: "row", alignItems: "center", gap: 14 },
  emptyTitle: { fontSize: 17, fontWeight: "800", color: MILO_COLORS.ink },
  emptyBody: { fontSize: 13, color: MILO_COLORS.inkSecondary, lineHeight: 19 },
  emptyHintStrip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorder,
    backgroundColor: "rgba(0,0,0,0.22)",
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  emptyHintText: { fontSize: 12, fontWeight: "600", color: MILO_COLORS.inkSecondary },
  addCta: {
    minHeight: 54,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: MILO_COLORS.tealGlow,
    paddingVertical: 15,
    borderRadius: 999,
    shadowColor: MILO_COLORS.tealGlow,
    shadowOpacity: 0.3,
    shadowRadius: 16,
    elevation: 6,
  },
  addCtaText: { color: "#070B0E", fontSize: 15.5, fontWeight: "800" },
  timelineCard: {
    backgroundColor: MILO_COLORS.glass,
    borderRadius: 22,
    padding: 16,
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorder,
    gap: 12,
  },
  timelineTitle: { fontSize: 15, fontWeight: "700", color: MILO_COLORS.ink },
  timelineRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  timelineRail: { alignItems: "center", gap: 2 },
  timelineDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: MILO_COLORS.goldGlow,
  },
  timelineLine: { width: 1.5, height: 18, backgroundColor: "rgba(229,193,123,0.4)" },
  timelineItem: { fontSize: 12.5, fontWeight: "600", color: MILO_COLORS.inkSecondary },
  privacyCallout: {
    flex: 0.9,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(229,193,123,0.3)",
    backgroundColor: "rgba(229,193,123,0.08)",
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  privacyCalloutText: { fontSize: 11, lineHeight: 15, color: MILO_COLORS.goldGlow },
  editorialCard: {
    backgroundColor: MILO_COLORS.glass,
    borderRadius: 22,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorder,
  },
  coverStage: {
    padding: 16,
    minHeight: 138,
    justifyContent: "space-between",
  },
  coverTopRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  eraChip: {
    backgroundColor: "rgba(255,255,255,0.14)",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  eraChipText: { fontSize: 11, fontWeight: "700", color: MILO_COLORS.ink },
  trashBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: "rgba(0,0,0,0.3)",
    alignItems: "center",
    justifyContent: "center",
  },
  coverBottom: { flexDirection: "row", alignItems: "flex-end", gap: 12 },
  storyTitle: { fontSize: 20, fontWeight: "800", color: MILO_COLORS.ink, lineHeight: 25 },
  dateRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  dateText: { fontSize: 12, fontWeight: "600", color: MILO_COLORS.inkSecondary },
  playCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: MILO_COLORS.tealGlow,
    alignItems: "center",
    justifyContent: "center",
    paddingLeft: 2,
  },
  storyBodyWrap: { padding: 16, gap: 12 },
  storyText: { fontSize: 14, lineHeight: 21, color: MILO_COLORS.inkSecondary },
  shareBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.08)",
  },
  shareLabelGroup: { flexDirection: "row", alignItems: "center", gap: 6 },
  shareLabel: { fontSize: 13, fontWeight: "600", color: MILO_COLORS.inkSecondary },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.7)",
    justifyContent: "flex-end",
  },
  modalCard: {
    backgroundColor: "#0D1B1E",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderColor: MILO_COLORS.glassBorder,
    padding: 20,
    gap: 12,
  },
  modalTitle: { fontSize: 19, fontWeight: "800", color: MILO_COLORS.ink },
  input: {
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorder,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
    color: MILO_COLORS.ink,
    backgroundColor: "rgba(0,0,0,0.3)",
  },
  modalActions: { flexDirection: "row", gap: 10, marginTop: 4 },
  cancelBtn: {
    flex: 1,
    minHeight: 48,
    justifyContent: "center",
    borderRadius: 999,
    backgroundColor: MILO_COLORS.glass,
    alignItems: "center",
  },
  cancelText: { fontSize: 15, fontWeight: "700", color: MILO_COLORS.inkSecondary },
  saveBtn: {
    flex: 1,
    minHeight: 48,
    justifyContent: "center",
    borderRadius: 999,
    backgroundColor: MILO_COLORS.tealGlow,
    alignItems: "center",
  },
  saveText: { fontSize: 15, fontWeight: "800", color: "#070B0E" },
});
