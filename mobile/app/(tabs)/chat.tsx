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
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import {
  BookmarkPlus,
  ChevronLeft,
  Keyboard,
  Mic,
  Pause,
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
import { miloApi } from "../../src/lib/api";
import { MILO_COLORS } from "../../src/theme/tokens";

export default function TalkStudioScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const {
    senior,
    language,
    orbExpression,
    orbSpeech,
    voiceSpeaking,
    voiceMode,
    conversationPhase,
    micLevel,
    wakeWordEnabled,
    micPermissionGranted,
    sendingChat,
    conversationTurns,
    storyCandidate,
    safetyResource,
    setOrbState,
    speakCurrentSpeech,
    sendChatTurn,
    clearStoryCandidate,
    startConversation,
    stopActiveVoice,
    submitOrInterruptVoice,
    toggleWakeWord,
    handleChatFocus,
    handleChatBlur,
  } = useMilo();

  const [input, setInput] = useState("");
  const [showTranscript, setShowTranscript] = useState(false);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);

  useFocusEffect(
    useCallback(() => {
      handleChatFocus();
      return () => {
        handleChatBlur();
      };
    }, [handleChatBlur, handleChatFocus])
  );

  useEffect(() => {
    if (showTranscript) {
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
    }
  }, [conversationTurns.length, showTranscript]);

  const sendMessage = async (textToSend: string, isJokeReq = false) => {
    if (!textToSend.trim() || sendingChat) return;
    setInput("");
    await sendChatTurn(textToSend, isJokeReq);
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 120);
  };

  const openKeyboardMode = () => {
    setShowTranscript(true);
    if (voiceMode === "conversation" && !sendingChat && !voiceSpeaking) {
      void stopActiveVoice(false, true);
    }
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
      clearStoryCandidate();
      setOrbState("laugh", "Saved safely to Memory Lane.", true);
    } catch (err) {
      Alert.alert("Could not save story", err instanceof Error ? err.message : "Error");
    }
  };

  const isKn = language === "kn";
  const isListening = conversationPhase === "listening";
  const isProcessing = sendingChat || conversationPhase === "processing";

  const voiceState: VoiceInteractionState = isListening
    ? "listening"
    : isProcessing
      ? "processing"
      : voiceSpeaking
        ? "speaking"
        : "idle";

  const stateTitle =
    voiceState === "listening"
      ? isKn
        ? "ಕೇಳಿಸಿಕೊಳ್ಳುತ್ತಿದ್ದೇನೆ — ಸಹಜವಾಗಿ ಮಾತನಾಡಿ"
        : "Listening — speak naturally"
      : voiceState === "processing"
        ? isKn
          ? "ಯೋಚಿಸುತ್ತಿದ್ದೇನೆ..."
          : "Thinking..."
        : voiceState === "speaking"
          ? isKn
            ? "ಮಾತನಾಡುತ್ತಿದ್ದೇನೆ..."
            : "Speaking..."
          : voiceMode === "standby"
            ? isKn
              ? 'ಎಚ್ಚರಿಸಲು "ಹೇ ಮಿಲೋ" ಎನ್ನಿ'
              : 'Say "Hey Milo" to wake'
            : orbExpression === "laugh"
              ? isKn
                ? "ನಿಮ್ಮೊಂದಿಗೆ ನಗುತ್ತಿದ್ದೇನೆ"
                : "Laughing with you"
              : isKn
                ? "ಮಾತನಾಡಲು ಮೈಕ್ ಒತ್ತಿ"
                : "Tap Mic to Talk";

  const lastAssistantTurn = [...conversationTurns]
    .reverse()
    .find((t) => t.role === "assistant");

  const barMultipliers = [0.45, 0.8, 1.0, 0.75, 0.5];

  return (
    <LinearGradient colors={["#050B0C", "#0B1B1D", "#050B0C"]} style={{ flex: 1 }}>
      <SafeAreaView edges={["top"]} style={{ flex: 1 }}>
        <KeyboardAvoidingView
          behavior="padding"
          keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 10}
          style={{ flex: 1 }}
        >
          {/* Minimal Immersive Top Bar */}
          <View style={styles.topBar}>
            <Pressable
              onPress={() => {
                handleChatBlur();
                router.push("/(tabs)");
              }}
              style={styles.topIconBtn}
            >
              <ChevronLeft size={20} color={MILO_COLORS.ink} />
            </Pressable>
            <Text style={styles.topTitle} numberOfLines={1} ellipsizeMode="tail">
              {isKn ? "ಮಿಲೋ ಮಾತು" : "Talk with Milo"}
            </Text>
            <View style={styles.topRightRow}>
              <Pressable
                onPress={() => {
                  if (voiceMode === "conversation") {
                    void stopActiveVoice(false);
                  } else if (voiceMode === "standby") {
                    void startConversation({ greet: false });
                  } else {
                    void toggleWakeWord();
                  }
                }}
                style={[
                  styles.wakeChip,
                  voiceMode !== "off" && styles.wakeChipActive,
                ]}
              >
                {voiceMode === "conversation" ? (
                  <Pause size={12} color="#050B0C" />
                ) : (
                  <Mic size={12} color={voiceMode !== "off" ? "#050B0C" : MILO_COLORS.tealGlow} />
                )}
                <Text
                  style={[
                    styles.wakeChipText,
                    voiceMode !== "off" && { color: "#050B0C" },
                  ]}
                >
                  {voiceMode === "conversation"
                    ? isKn
                      ? "ನೇರ · ನಿಲ್ಲಿ"
                      : "Live · Pause"
                    : voiceMode === "standby"
                      ? isKn
                        ? "ಸಿದ್ಧ"
                        : "Standby"
                      : isKn
                        ? "ವಿರಾಮ"
                        : "Paused"}
                </Text>
              </Pressable>

              <Pressable
                onPress={() =>
                  void sendMessage(
                    isKn
                      ? "ದೈನಂದಿನ ಜೀವನ, ಕಾಫಿ, ಆಹಾರ ಅಥವಾ ಕುಟುಂಬದ ಬಗ್ಗೆ ಒಂದು ಚಿಕ್ಕ ತಮಾಷೆ ಹೇಳಿ!"
                      : "Tell me a short, genuinely funny joke about everyday life, food, coffee, or travel!",
                    true
                  )
                }
                style={styles.jokeChip}
              >
                <Smile size={14} color={MILO_COLORS.goldGlow} />
                <Text style={styles.jokeChipText}>{isKn ? "ತಮಾಷೆ" : "Joke"}</Text>
              </Pressable>
            </View>
          </View>

          {!showTranscript ? (
            <View style={styles.studioStage}>
              <HarmonicOrbStage state={voiceState} size={156}>
                <MiloOrb
                  expression={isListening ? "listen" : orbExpression}
                  speaking={voiceSpeaking}
                  size={134}
                />
              </HarmonicOrbStage>

              <View style={styles.statePill}>
                {isListening && (
                  <View style={styles.meterRow}>
                    {barMultipliers.map((mult, idx) => (
                      <View
                        key={idx}
                        style={[
                          styles.meterBar,
                          {
                            height: Math.max(4, Math.round((4 + micLevel * 14) * mult)),
                          },
                        ]}
                      />
                    ))}
                  </View>
                )}
                <Text style={styles.statePillText}>{stateTitle}</Text>
              </View>

              <Pressable
                onPress={openKeyboardMode}
                style={styles.captionCard}
              >
                <Text style={styles.captionText} numberOfLines={4}>
                  {orbSpeech || lastAssistantTurn?.content}
                </Text>
                <Text style={styles.captionHint}>
                  {voiceMode === "conversation"
                    ? isKn
                      ? "ಹ್ಯಾಂಡ್ಸ್-ಫ್ರೀ ಸಕ್ರಿಯವಾಗಿದೆ — ಮಾತು ಮುಗಿದಾಗ ಸ್ವಲ್ಪ ನಿಲ್ಲಿ · ಟೈಪ್ ಮಾಡಲು ಒತ್ತಿ"
                      : "Hands-free active — pause briefly when done speaking · Tap for keyboard"
                    : isKn
                      ? "ಸಂಭಾಷಣೆ ಮತ್ತು ಕೀಬೋರ್ಡ್ ತೆರೆಯಲು ಒತ್ತಿ"
                      : "Tap card to open conversation & keyboard"}
                </Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.transcriptWrap}>
              <View style={styles.transcriptHeader}>
                <Text style={styles.transcriptTitle}>{isKn ? "ಸಂಭಾಷಣೆ" : "Conversation"}</Text>
                <Pressable onPress={() => setShowTranscript(false)} style={styles.closeTranscript}>
                  <X size={15} color={MILO_COLORS.tealGlow} />
                  <Text style={styles.closeText}>{isKn ? "ಆರ್ಬ್ ನೋಟ" : "Orb View"}</Text>
                </Pressable>
              </View>

              <ScrollView
                ref={scrollRef}
                style={{ flex: 1 }}
                contentContainerStyle={styles.chatContent}
              >
                {conversationTurns.length === 0 ? (
                  <Text style={styles.emptyHistory}>
                    {isKn
                      ? '"ಹೇ ಮಿಲೋ" ಎನ್ನಿ ಅಥವಾ ಸಹಜವಾಗಿ ಮಾತನಾಡಿ—ಮಿಲೋ ನಿಮ್ಮ ಕಥೆಗಳು ಮತ್ತು ತಮಾಷೆಗಳನ್ನು ನೆನಪಿಟ್ಟುಕೊಳ್ಳುತ್ತಾನೆ.'
                      : 'Say "Hey Milo" or speak naturally—Milo remembers your stories, preferences, and jokes.'}
                  </Text>
                ) : (
                  conversationTurns.map((turn) => {
                    const isUser = turn.role === "user";
                    return (
                      <View
                        key={turn.id}
                        style={[
                          styles.msgBubble,
                          isUser ? styles.userBubble : styles.botBubble,
                        ]}
                      >
                        <Text
                          style={[
                            styles.msgText,
                            isUser && { color: "#050B0C", fontWeight: "600" },
                          ]}
                        >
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
              <Text style={styles.safetyTitle}>
                {isKn ? "ತುರ್ತು ಬೆಂಬಲ ಸಹಾಯವಾಣಿ" : "Immediate Support Resource"}
              </Text>
              <Text style={styles.safetyBody}>{safetyResource}</Text>
            </View>
          )}

          {storyCandidate && (
            <View style={styles.storyBanner}>
              <View style={{ flex: 1 }}>
                <Text style={styles.storyBannerLabel}>
                  {isKn ? "ನೆನಪಿನ ಪುಸ್ತಕದಲ್ಲಿ ಉಳಿಸಬೇಕೇ?" : "Save to Memory Lane?"}
                </Text>
                <Text style={styles.storyBannerTitle}>{storyCandidate.title}</Text>
              </View>
              <Pressable onPress={() => void saveSuggestedStory()} style={styles.saveStoryBtn}>
                <BookmarkPlus size={15} color="#050B0C" />
                <Text style={styles.saveStoryText}>{isKn ? "ಉಳಿಸಿ" : "Save"}</Text>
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
                disabled={sendingChat}
                style={styles.sendBtn}
              >
                <Send size={18} color="#050B0C" />
              </Pressable>
            </View>
          )}

          {/* Studio 3-Button Control Dock cleanly above the raised center tab orb */}
          <View style={[styles.dock, { paddingBottom: Math.max(134, 118 + insets.bottom) }]}>
            <Pressable
              onPress={() => {
                if (showTranscript) {
                  setShowTranscript(false);
                } else {
                  openKeyboardMode();
                }
              }}
              style={styles.sideDockBtn}
              accessibilityLabel="Toggle keyboard and chat log"
            >
              <Keyboard size={20} color={MILO_COLORS.ink} />
            </Pressable>

            <Pressable
              onPress={() => void submitOrInterruptVoice()}
              style={[
                styles.mainMicBtn,
                (isListening || voiceSpeaking) && styles.mainMicActive,
              ]}
              accessibilityLabel={
                voiceSpeaking
                  ? "Stop speaking and listen"
                  : isListening
                    ? "Send voice now"
                    : "Start hands-free voice conversation"
              }
            >
              {voiceSpeaking ? (
                <Square size={22} color="#FFFFFF" />
              ) : isListening ? (
                <Send size={22} color="#FFFFFF" />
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
    gap: 8,
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 6,
  },
  topIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: MILO_COLORS.glass,
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  topTitle: { flex: 1, fontSize: 15, fontWeight: "700", color: MILO_COLORS.ink },
  topRightRow: { flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 0 },
  wakeChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorderBright,
    backgroundColor: "rgba(46, 229, 181, 0.12)",
  },
  wakeChipActive: {
    backgroundColor: MILO_COLORS.tealGlow,
    borderColor: MILO_COLORS.tealGlow,
  },
  wakeChipText: { fontSize: 11.5, fontWeight: "700", color: MILO_COLORS.tealGlow },
  jokeChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(251, 191, 36, 0.35)",
    backgroundColor: "rgba(251, 191, 36, 0.12)",
  },
  jokeChipText: { fontSize: 11.5, fontWeight: "700", color: MILO_COLORS.goldGlow },
  studioStage: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 22,
    gap: 14,
  },
  statePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 18,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: MILO_COLORS.glass,
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorderBright,
  },
  meterRow: { flexDirection: "row", alignItems: "center", gap: 2.5, height: 18 },
  meterBar: {
    width: 3,
    borderRadius: 1.5,
    backgroundColor: MILO_COLORS.tealGlow,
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
    paddingBottom: 134,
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
