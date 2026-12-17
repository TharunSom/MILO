import React, { useCallback, useEffect, useRef, useState, type ComponentRef } from "react";
import {
  Alert,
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
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from "expo-audio";
import {
  BookmarkPlus,
  ChevronLeft,
  Keyboard,
  Mic,
  Send,
  Smile,
  Square,
  Volume2,
  X,
} from "lucide-react-native";
import { HarmonicOrbStage } from "../../src/components/HarmonicOrbStage";
import { MiloOrb } from "../../src/components/MiloOrb";
import type { VoiceInteractionState } from "../../src/components/VoiceOrb";
import { useMilo } from "../../src/context/MiloContext";
import { miloApi, type ChatResponse, type ConversationTurn } from "../../src/lib/api";
import { MILO_COLORS } from "../../src/theme/tokens";

export default function TalkStudioScreen() {
  const router = useRouter();
  const {
    senior,
    language,
    orbExpression,
    orbSpeech,
    voiceSpeaking,
    setOrbState,
    speakCurrentSpeech,
  } = useMilo();

  const [turns, setTurns] = useState<ConversationTurn[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [showTranscript, setShowTranscript] = useState(false);
  const [storyCandidate, setStoryCandidate] = useState<ChatResponse["story_candidate"]>(null);
  const [safetyResource, setSafetyResource] = useState<string | null>(null);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);

  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(recorder);

  const loadHistory = useCallback(async () => {
    if (!senior) return;
    try {
      const list = await miloApi.chatHistory(senior.id);
      setTurns(list);
    } catch {
      // ignore initial offline
    }
  }, [senior]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const sendMessage = async (textToSend: string, isJokeReq = false) => {
    if (!senior || !textToSend.trim() || sending) return;
    const clean = textToSend.trim();
    setInput("");
    setSending(true);
    setOrbState("think", "Thinking carefully...");

    try {
      const res = await miloApi.chat({
        senior_id: senior.id,
        message: clean,
        language,
        screen_context: "chat",
        request_joke: isJokeReq,
      });

      setOrbState(res.orb_expression, res.reply, res.is_joke);
      setStoryCandidate(res.story_candidate);
      if (res.safety_triggered && res.support_resource) {
        setSafetyResource(res.support_resource);
      }
      await loadHistory();
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 120);
      void speakCurrentSpeech(res.reply, true);
    } catch (err) {
      setOrbState(
        "care",
        err instanceof Error ? err.message : "Add GEMINI_API_KEY in backend/.env to talk live."
      );
    } finally {
      setSending(false);
    }
  };

  const toggleVoiceRecording = async () => {
    if (recorderState.isRecording) {
      try {
        await recorder.stop();
        const uri = recorder.uri;
        setOrbState("think", "Processing your voice...");
        if (uri) {
          const stt = await miloApi.transcribeAudio(uri, language);
          if (stt.text) {
            await sendMessage(stt.text);
          } else {
            setOrbState("calm", "I did not catch that clearly—tap the mic whenever you are ready.");
          }
        }
      } catch (err) {
        setOrbState("care", err instanceof Error ? err.message : "Voice transcription failed.");
      }
      return;
    }

    const perm = await requestRecordingPermissionsAsync();
    if (!perm.granted) {
      Alert.alert("Microphone Permission", "Please enable microphone access to speak with MILO.");
      return;
    }

    await setAudioModeAsync({
      allowsRecording: true,
      playsInSilentMode: true,
    });
    await recorder.prepareToRecordAsync();
    recorder.record();
    setOrbState("listen", "I'm listening...");
  };

  const saveSuggestedStory = async () => {
    if (!senior || !storyCandidate) return;
    try {
      await miloApi.createMemory({
        senior_id: senior.id,
        title: storyCandidate.title,
        story_text: storyCandidate.story_text,
        era_or_tag: storyCandidate.era_or_tag,
        language,
        extracted_by_ai: true,
        shared_with_family: false,
      });
      setStoryCandidate(null);
      setOrbState("laugh", "Saved safely to Memory Lane.", true);
    } catch (err) {
      Alert.alert("Could not save story", err instanceof Error ? err.message : "Error");
    }
  };

  const voiceState: VoiceInteractionState = recorderState.isRecording
    ? "listening"
    : sending
      ? "processing"
      : voiceSpeaking
        ? "speaking"
        : "idle";

  const stateTitle =
    voiceState === "listening"
      ? "I'm listening..."
      : voiceState === "processing"
        ? "Thinking..."
        : voiceState === "speaking"
          ? "Speaking..."
          : orbExpression === "laugh"
            ? "Laughing with you"
            : "Ready when you are";

  const lastAssistantTurn = [...turns].reverse().find((t) => t.role === "assistant");

  return (
    <LinearGradient colors={["#050B0C", "#0B1B1D", "#050B0C"]} style={{ flex: 1 }}>
      <SafeAreaView edges={["top"]} style={{ flex: 1 }}>
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={{ flex: 1 }}
        >
          {/* Minimal Immersive Top Bar */}
          <View style={styles.topBar}>
            <Pressable onPress={() => router.push("/(tabs)")} style={styles.topIconBtn}>
              <ChevronLeft size={20} color={MILO_COLORS.ink} />
            </Pressable>
            <Text style={styles.topTitle}>Talk with Milo</Text>
            <Pressable
              onPress={() => void sendMessage("Tell me a short cheerful robot joke!", true)}
              style={styles.jokeChip}
            >
              <Smile size={14} color={MILO_COLORS.goldGlow} />
              <Text style={styles.jokeChipText}>Joke</Text>
            </Pressable>
          </View>

          {!showTranscript ? (
            <View style={styles.studioStage}>
              <HarmonicOrbStage state={voiceState} size={172}>
                <MiloOrb
                  expression={recorderState.isRecording ? "listen" : orbExpression}
                  speaking={voiceSpeaking}
                  size={148}
                />
              </HarmonicOrbStage>

              <View style={styles.statePill}>
                <Text style={styles.statePillText}>{stateTitle}</Text>
              </View>

              <Pressable
                onPress={() => setShowTranscript(true)}
                style={styles.captionCard}
              >
                <Text style={styles.captionText} numberOfLines={4}>
                  {lastAssistantTurn?.content || orbSpeech}
                </Text>
                <Text style={styles.captionHint}>Tap to open conversation &amp; keyboard</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.transcriptWrap}>
              <View style={styles.transcriptHeader}>
                <Text style={styles.transcriptTitle}>Conversation</Text>
                <Pressable onPress={() => setShowTranscript(false)} style={styles.closeTranscript}>
                  <X size={15} color={MILO_COLORS.tealGlow} />
                  <Text style={styles.closeText}>Orb View</Text>
                </Pressable>
              </View>

              <ScrollView
                ref={scrollRef}
                style={{ flex: 1 }}
                contentContainerStyle={styles.chatContent}
              >
                {turns.length === 0 ? (
                  <Text style={styles.emptyHistory}>
                    Speak or type below—Milo remembers your stories, preferences, and jokes.
                  </Text>
                ) : (
                  turns.map((turn) => {
                    const isUser = turn.role === "user";
                    return (
                      <View
                        key={turn.id}
                        style={[
                          styles.msgBubble,
                          isUser ? styles.userBubble : styles.botBubble,
                        ]}
                      >
                        <Text style={[styles.msgText, isUser && { color: "#050B0C", fontWeight: "600" }]}>
                          {turn.content}
                        </Text>
                      </View>
                    );
                  })
                )}
              </ScrollView>
            </View>
          )}

          {safetyResource && (
            <View style={styles.safetyCard}>
              <Text style={styles.safetyTitle}>Immediate Support Resource</Text>
              <Text style={styles.safetyBody}>{safetyResource}</Text>
            </View>
          )}

          {storyCandidate && (
            <View style={styles.storyBanner}>
              <View style={{ flex: 1 }}>
                <Text style={styles.storyBannerLabel}>Save to Memory Lane?</Text>
                <Text style={styles.storyBannerTitle}>{storyCandidate.title}</Text>
              </View>
              <Pressable onPress={() => void saveSuggestedStory()} style={styles.saveStoryBtn}>
                <BookmarkPlus size={15} color="#050B0C" />
                <Text style={styles.saveStoryText}>Save</Text>
              </Pressable>
            </View>
          )}

          {showTranscript && (
            <View style={styles.inputRow}>
              <TextInput
                value={input}
                onChangeText={setInput}
                placeholder={
                  language === "kn"
                    ? "ಕನ್ನಡ ಅಥವಾ ಇಂಗ್ಲಿಷ್‌ನಲ್ಲಿ ಬರೆಯಿರಿ..."
                    : "Message Milo or tell a joke..."
                }
                placeholderTextColor={MILO_COLORS.inkMuted}
                style={styles.darkInput}
                onSubmitEditing={() => void sendMessage(input)}
              />
              <Pressable
                onPress={() => void sendMessage(input)}
                disabled={sending}
                style={styles.sendBtn}
              >
                <Send size={18} color="#050B0C" />
              </Pressable>
            </View>
          )}

          {/* Studio 3-Button Control Dock above Floating Tab Bar */}
          <View style={styles.dock}>
            <Pressable
              onPress={() => setShowTranscript((v) => !v)}
              style={styles.sideDockBtn}
              accessibilityLabel="Toggle keyboard and chat log"
            >
              <Keyboard size={20} color={MILO_COLORS.ink} />
            </Pressable>

            <Pressable
              onPress={() => void toggleVoiceRecording()}
              style={[
                styles.mainMicBtn,
                recorderState.isRecording && styles.mainMicActive,
              ]}
              accessibilityLabel="Record voice"
            >
              {recorderState.isRecording ? (
                <Square size={22} color="#FFFFFF" />
              ) : (
                <Mic size={24} color="#050B0C" />
              )}
            </Pressable>

            <Pressable
              onPress={() => void speakCurrentSpeech(lastAssistantTurn?.content || orbSpeech)}
              style={styles.sideDockBtn}
              accessibilityLabel="Speak last response"
            >
              <Volume2 size={20} color={MILO_COLORS.ink} />
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 6,
  },
  topIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: MILO_COLORS.glass,
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  topTitle: { fontSize: 17, fontWeight: "700", color: MILO_COLORS.ink },
  jokeChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(251, 191, 36, 0.35)",
    backgroundColor: "rgba(251, 191, 36, 0.12)",
  },
  jokeChipText: { fontSize: 12, fontWeight: "700", color: MILO_COLORS.goldGlow },
  studioStage: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 22,
    gap: 14,
  },
  statePill: {
    paddingHorizontal: 18,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: MILO_COLORS.glass,
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorderBright,
  },
  statePillText: { fontSize: 13.5, fontWeight: "600", color: MILO_COLORS.ink },
  captionCard: {
    width: "100%",
    backgroundColor: MILO_COLORS.glass,
    borderRadius: 22,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorder,
    gap: 6,
  },
  captionText: { fontSize: 14.5, lineHeight: 21, color: MILO_COLORS.ink, textAlign: "center" },
  captionHint: { fontSize: 11, fontWeight: "600", color: MILO_COLORS.tealGlow, textAlign: "center" },
  transcriptWrap: { flex: 1, paddingHorizontal: 16, paddingTop: 6 },
  transcriptHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingBottom: 8,
  },
  transcriptTitle: { fontSize: 15, fontWeight: "700", color: MILO_COLORS.ink },
  closeTranscript: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: MILO_COLORS.glass,
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorder,
  },
  closeText: { fontSize: 12, fontWeight: "700", color: MILO_COLORS.tealGlow },
  chatContent: { gap: 10, paddingBottom: 14 },
  emptyHistory: { fontSize: 14, color: MILO_COLORS.inkMuted, textAlign: "center", marginTop: 28 },
  msgBubble: {
    maxWidth: "84%",
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  userBubble: { alignSelf: "flex-end", backgroundColor: MILO_COLORS.tealGlow },
  botBubble: {
    alignSelf: "flex-start",
    backgroundColor: MILO_COLORS.glassElevated,
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorder,
  },
  msgText: { fontSize: 14, lineHeight: 20, color: MILO_COLORS.ink },
  safetyCard: {
    marginHorizontal: 16,
    marginBottom: 8,
    padding: 12,
    borderRadius: 16,
    backgroundColor: "rgba(225,29,72,0.22)",
    borderWidth: 1,
    borderColor: MILO_COLORS.dangerGlow,
  },
  safetyTitle: { fontSize: 13, fontWeight: "800", color: "#FFE4E6" },
  safetyBody: { fontSize: 12, color: "#FECDD3", marginTop: 2 },
  storyBanner: {
    marginHorizontal: 16,
    marginBottom: 8,
    padding: 12,
    borderRadius: 16,
    backgroundColor: "rgba(45,212,191,0.14)",
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorderBright,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  storyBannerLabel: { fontSize: 11, fontWeight: "700", color: MILO_COLORS.tealGlow },
  storyBannerTitle: { fontSize: 14, fontWeight: "700", color: MILO_COLORS.ink },
  saveStoryBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: MILO_COLORS.tealGlow,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  saveStoryText: { fontSize: 12, fontWeight: "800", color: "#050B0C" },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  darkInput: {
    flex: 1,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorder,
    backgroundColor: MILO_COLORS.glass,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 14,
    color: MILO_COLORS.ink,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: MILO_COLORS.tealGlow,
    alignItems: "center",
    justifyContent: "center",
  },
  dock: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 26,
    paddingBottom: 102,
    paddingTop: 6,
  },
  sideDockBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: MILO_COLORS.glass,
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  mainMicBtn: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: MILO_COLORS.tealGlow,
    borderWidth: 3,
    borderColor: "rgba(255,255,255,0.4)",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: MILO_COLORS.tealGlow,
    shadowOpacity: 0.45,
    shadowRadius: 14,
    elevation: 8,
  },
  mainMicActive: {
    backgroundColor: MILO_COLORS.danger,
    borderColor: MILO_COLORS.dangerGlow,
  },
});
