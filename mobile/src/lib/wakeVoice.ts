import { RecordingPresets, type RecordingOptions } from "expo-audio";

/**
 * Low-bandwidth mono 16kHz recording preset with real-time metering enabled
 * for voice-activity detection (VAD) and fast Groq Whisper uploads.
 */
export const MILO_VOICE_RECORDING_OPTIONS: RecordingOptions = {
  ...RecordingPresets.HIGH_QUALITY,
  sampleRate: 16000,
  numberOfChannels: 1,
  bitRate: 64000,
  isMeteringEnabled: true,
  android: {
    ...RecordingPresets.HIGH_QUALITY.android,
    sampleRate: 16000,
    audioSource: "voice_recognition",
  },
  ios: {
    ...RecordingPresets.HIGH_QUALITY.ios,
    sampleRate: 16000,
  },
};

const HALLUCINATION_SET = new Set([
  "thank you",
  "thank you.",
  "thanks",
  "thanks.",
  "thank you for watching",
  "thank you for watching.",
  "thanks for watching",
  "thanks for watching.",
  "you",
  "you.",
  "bye",
  "bye.",
  "subtitles by the amara.org community",
  "amara.org",
  "...",
  ".",
]);

/** Filters empty strings and known Whisper silence hallucinations. */
export function isWhisperSilenceHallucination(text: string): boolean {
  const cleaned = text.trim();
  if (!cleaned) return true;
  const lower = cleaned.toLowerCase().replace(/\s+/g, " ");
  if (HALLUCINATION_SET.has(lower)) return true;
  // Reject punctuation-only artifacts
  if (/^[\s.,!?;:\-…'"()]+$/.test(cleaned)) return true;
  return false;
}

/**
 * Detects spoken wake phrases ("Hey Milo", "Hi Milo", "Milo", Kannada equivalents,
 * and common Whisper phonetic spellings) and returns any trailing command.
 */
export function parseWakeWord(rawText: string): { matched: boolean; command: string } {
  const trimmed = rawText.trim();
  if (!trimmed) return { matched: false, command: "" };

  const enGreetRegex =
    /(?:^|[\s,.;:!?])(?:hey|hi|hello|ok|okay|yo|dear|a)\s+(?:milo|mylo|milow|meelo|my\s+low)\b[\s,.:;!?-]*(.*)$/i;
  const m1 = trimmed.match(enGreetRegex);
  if (m1) {
    return { matched: true, command: (m1[1] || "").trim() };
  }

  const enDirectRegex = /^(?:milo|mylo|milow|meelo)\b[\s,.:;!?-]*(.*)$/i;
  const m2 = trimmed.match(enDirectRegex);
  if (m2) {
    return { matched: true, command: (m2[1] || "").trim() };
  }

  const knRegex =
    /(?:^|\s)(?:ಹೇ|ಹಲೋ|ಓಕೆ|ನಮಸ್ಕಾರ)?\s*(?:ಮೈಲೋ|ಮಿಲೋ)[\s,.:;!?-]*(.*)$/u;
  const m3 = trimmed.match(knRegex);
  if (m3) {
    return { matched: true, command: (m3[1] || "").trim() };
  }

  return { matched: false, command: "" };
}

/** Detects natural voice commands to pause active conversation and return to standby. */
export function isSleepCommand(rawText: string): boolean {
  const lower = rawText.trim().toLowerCase();
  if (!lower) return false;
  return (
    /\b(?:bye\s+milo|goodbye\s+milo|go\s+to\s+sleep|stop\s+listening|pause\s+milo|that's\s+all|thats\s+all|good\s+night\s+milo)\b/i.test(
      lower
    ) || /(?:ಸಾಕು\s*ಮಿಲೋ|ಬೈ\s*ಮಿಲೋ|ನಿಲ್ಲಿಸು)/u.test(rawText)
  );
}

/** Warm instant verbal reply when "Hey Milo" is called without a trailing question. */
export function wakeAckPhrase(language: "en" | "kn", preferredName?: string | null): string {
  const name = preferredName?.trim();
  if (language === "kn") {
    return name
      ? `ಹೌದು ${name}, ಹೇಳಿ! ನಾನು ಕೇಳುತ್ತಿದ್ದೇನೆ.`
      : "ಹೌದು, ಹೇಳಿ! ನಾನು ಕೇಳುತ್ತಿದ್ದೇನೆ.";
  }
  return name
    ? `Yes ${name}, I'm right here! What would you like to talk about?`
    : "I'm right here! What would you like to talk about?";
}

/** Sleep confirmation phrase when returning from active conversation to standby. */
export function sleepAckPhrase(language: "en" | "kn", preferredName?: string | null): string {
  const name = preferredName?.trim();
  if (language === "kn") {
    return name
      ? `ಸರಿ ${name}. ಮತ್ತೆ ಮಾತನಾಡಬೇಕಾದರೆ ಹೇ ಮಿಲೋ ಎಂದು ಕರೆಯಿರಿ.`
      : "ಸರಿ! ಮತ್ತೆ ಮಾತನಾಡಬೇಕಾದರೆ ಹೇ ಮಿಲೋ ಎಂದು ಕರೆಯಿರಿ.";
  }
  return name
    ? `Anytime, ${name}. Just say Hey Milo whenever you want to chat.`
    : "Anytime! Just say Hey Milo whenever you want to chat.";
}
