import React, { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ChevronDown, ChevronUp, Mic, Smile, Volume2 } from "lucide-react-native";
import { useMilo } from "../context/MiloContext";
import { MILO_COLORS } from "../theme/tokens";

export function FloatingMiloGuide() {
  const {
    language,
    orbExpression,
    orbSpeech,
    askMiloJoke,
    speakCurrentSpeech,
    voiceSpeaking,
    voiceMode,
    conversationPhase,
    micLevel,
    toggleWakeWord,
    startConversation,
    stopActiveVoice,
    currentScreen,
  } = useMilo();
  const [expanded, setExpanded] = useState(true);

  useEffect(() => {
    if (voiceMode === "conversation" || voiceSpeaking) {
      setExpanded(true);
    }
  }, [voiceMode, voiceSpeaking]);

  if (currentScreen === "chat") {
    return null;
  }

  const isKn = language === "kn";
  const wakeActive = voiceMode !== "off";
  const statusLabel = voiceSpeaking
    ? isKn
      ? "ಮಾತನಾಡುತ್ತಿದ್ದೇನೆ"
      : "Speaking"
    : conversationPhase === "listening"
      ? isKn
        ? "ಕೇಳುತ್ತಿದ್ದೇನೆ"
        : "Listening"
      : conversationPhase === "processing"
        ? isKn
          ? "ಯೋಚಿಸುತ್ತಿದ್ದೇನೆ"
          : "Thinking"
        : voiceMode === "standby"
          ? isKn
            ? "ಹೇ ಮಿಲೋ"
            : "Hey Milo"
          : orbExpression === "laugh"
            ? isKn
              ? "ಖುಷಿ"
              : "Playful"
            : orbExpression === "care"
              ? isKn
                ? "ಕಾಳಜಿ"
                : "Supportive"
              : isKn
                ? "ಸಿದ್ಧ"
                : "Ready";

  const onToggleWake = () => {
    if (voiceMode === "conversation") {
      void stopActiveVoice(true);
    } else if (voiceMode === "standby") {
      void startConversation({ greet: true });
    } else {
      void toggleWakeWord();
    }
  };

  const micPillLabel =
    voiceMode === "conversation"
      ? isKn
        ? "ನೇರ · ನಿಲ್ಲಿ"
        : "Live · Pause"
      : voiceMode === "standby"
        ? isKn
          ? "ಹೇ ಮಿಲೋ"
          : "Hey Milo"
        : isKn
          ? "ಮೈಕ್ ಆಫ್"
          : "Enable Mic";

  return (
    <View style={styles.container} pointerEvents="box-none">
      {expanded ? (
        <View style={styles.bubble}>
          <View style={styles.header}>
            <View style={styles.statusRow}>
              <View
                style={[
                  styles.liveDot,
                  wakeActive && styles.liveDotBright,
                  micLevel > 0.14 && { backgroundColor: MILO_COLORS.goldGlow, transform: [{ scale: 1.25 }] },
                ]}
              />
              <Text style={styles.statusText} numberOfLines={1}>
                MILO · {statusLabel}
              </Text>
            </View>
            <View style={styles.actions}>
              <Pressable
                onPress={onToggleWake}
                style={[styles.actionPill, wakeActive && styles.actionPillActive]}
                accessibilityLabel="Toggle Hey Milo hands-free wake word"
              >
                <Mic size={11} color={wakeActive ? "#070B0E" : MILO_COLORS.tealGlow} />
                <Text style={[styles.actionText, wakeActive && { color: "#070B0E" }]}>
                  {micPillLabel}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => void askMiloJoke()}
                style={styles.actionPill}
                accessibilityLabel="Ask Milo for a joke"
              >
                <Smile size={11} color={MILO_COLORS.tealGlow} />
                <Text style={styles.actionText}>{isKn ? "ತಮಾಷೆ" : "Joke"}</Text>
              </Pressable>
              <Pressable
                onPress={() => void speakCurrentSpeech()}
                style={[styles.actionPill, voiceSpeaking && styles.actionPillActive]}
                accessibilityLabel="Speak Milo message"
              >
                <Volume2 size={11} color={voiceSpeaking ? "#070B0E" : MILO_COLORS.tealGlow} />
                <Text style={[styles.actionText, voiceSpeaking && { color: "#070B0E" }]}>
                  {isKn ? "ಧ್ವನಿ" : "Voice"}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setExpanded(false)}
                hitSlop={8}
                style={styles.collapseBtn}
                accessibilityLabel="Minimize Milo guide"
              >
                <ChevronDown size={15} color={MILO_COLORS.inkMuted} />
              </Pressable>
            </View>
          </View>
          <Text style={styles.speech} numberOfLines={2}>
            {orbSpeech}
          </Text>
        </View>
      ) : (
        <Pressable onPress={() => setExpanded(true)} style={styles.miniPill}>
          <View style={[styles.liveDot, wakeActive && styles.liveDotBright]} />
          <Text style={styles.miniText}>MILO · {statusLabel}</Text>
          <ChevronUp size={13} color={MILO_COLORS.tealGlow} />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  // Generous bottom margin clears the elevated central Talk orb cleanly
  container: {
    alignItems: "center",
    paddingHorizontal: 14,
    marginBottom: 24,
  },
  bubble: {
    width: "100%",
    backgroundColor: "rgba(11, 20, 24, 0.96)",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "rgba(46, 229, 181, 0.24)",
    paddingHorizontal: 12,
    paddingVertical: 9,
    shadowColor: "#000000",
    shadowOpacity: 0.45,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
    gap: 6,
  },
  statusRow: { flexDirection: "row", alignItems: "center", gap: 5, flexShrink: 1 },
  liveDot: {
    width: 6.5,
    height: 6.5,
    borderRadius: 3.5,
    backgroundColor: MILO_COLORS.inkMuted,
  },
  liveDotBright: {
    backgroundColor: MILO_COLORS.tealGlow,
  },
  statusText: {
    fontSize: 10,
    fontWeight: "700",
    color: MILO_COLORS.tealGlow,
    letterSpacing: 0.5,
  },
  actions: { flexDirection: "row", alignItems: "center", gap: 5 },
  actionPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3.5,
    backgroundColor: "rgba(46, 229, 181, 0.14)",
    paddingHorizontal: 7.5,
    paddingVertical: 4,
    borderRadius: 999,
  },
  actionPillActive: { backgroundColor: MILO_COLORS.tealGlow },
  actionText: { fontSize: 10.5, fontWeight: "700", color: MILO_COLORS.tealGlow },
  collapseBtn: { paddingLeft: 1 },
  speech: {
    fontSize: 12.5,
    lineHeight: 17,
    color: MILO_COLORS.ink,
    fontWeight: "500",
  },
  miniPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(11, 20, 24, 0.94)",
    borderWidth: 1,
    borderColor: "rgba(46, 229, 181, 0.28)",
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: 999,
  },
  miniText: { fontSize: 11, fontWeight: "700", color: MILO_COLORS.ink },
});
