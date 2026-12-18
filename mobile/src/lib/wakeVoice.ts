import { RecordingPresets, type RecordingOptions } from "expo-audio";

/**
 * High-clarity mono 44.1kHz recording preset with real-time metering enabled
 * so Groq Whisper receives crisp human consonants instead of muffled 16kHz audio.
 */
export const MILO_VOICE_RECORDING_OPTIONS: RecordingOptions = {
  ...RecordingPresets.HIGH_QUALITY,
  sampleRate: 44100,
  numberOfChannels: 1,
  bitRate: 96000,
  isMeteringEnabled: true,
  android: {
    ...RecordingPresets.HIGH_QUALITY.android,
    sampleRate: 44100,
  },
  ios: {
    ...RecordingPresets.HIGH_QUALITY.ios,
    sampleRate: 44100,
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
  "oh",
  "oh...",
  "there",
  "there.",
  "bye",
  "bye.",
  "subtitles by the amara.org community",
  "amara.org",
  "...",
  "..",
  ".",
]);

/** Filters empty strings, punctuation, and known Whisper silence/non-target hallucinations. */
export function isWhisperSilenceHallucination(text: string): boolean {
  const cleaned = text.trim();
  if (!cleaned) return true;
  const lower = cleaned.toLowerCase().replace(/\s+/g, " ");
  if (HALLUCINATION_SET.has(lower)) return true;
  if (/(?:subscribe|ghiền mì gõ|amara\.org|subtitles by)/i.test(lower)) return true;
  // Reject punctuation-only artifacts
  if (/^[\s.,!?;:\-…'"()]+$/.test(cleaned)) return true;
  // Reject foreign-script silence hallucinations (only Latin EN & Kannada supported)
  if (/[^\u0000-\u024F\u0C80-\u0CFF\s.,!?;:'"()\-0-9₹°]/.test(cleaned)) return true;
  return false;
}

/**
 * Detects spoken wake phrases ("Hey Milo", "Hi Milo", "Milo", Kannada equivalents,
 * and common Whisper phonetic variants) and returns any trailing command.
 */
export function parseWakeWord(rawText: string): { matched: boolean; command: string } {
  const trimmed = rawText.trim();
  if (!trimmed) return { matched: false, command: "" };

  const enGreetRegex =
    /(?:^|[\s,.;:!?])(?:hey|hi|hello|ok|okay|yo|eh|dear|a|two,?\s*hey)\s*[,\s]*(?:milo|mylo|milow|meelo|melo|my\s+low|my\s+love|below|mila|mallow)\b[\s,.:;!?-]*(.*)$/i;
  const m1 = trimmed.match(enGreetRegex);
  if (m1) {
    return { matched: true, command: (m1[1] || "").trim() };
  }

  const enDirectRegex = /^(?:milo|mylo|milow|meelo|melo)\b[\s,.:;!?-]*(.*)$/i;
  const m2 = trimmed.match(enDirectRegex);
  if (m2) {
    return { matched: true, command: (m2[1] || "").trim() };
  }

  const knRegex =
    /(?:^|\s)(?:ಹೇ|ಹಲೋ|ಓಕೆ|ನಮಸ್ಕಾರ)?\s*(?:ಮೈಲೋ|ಮಿಲೋ|ಮೈಲೊ|ಮೇಲೋ)[\s,.:;!?-]*(.*)$/u;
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
    ) || /(?:ಸಾಕು\s*(?:ಮಿಲೋ|ಮೈಲೋ)|(?:ಮಿಲೋ|ಮೈಲೋ)\s*ಸಾಕು|ಬೈ\s*(?:ಮಿಲೋ|ಮೈಲೋ)|ನಿಲ್ಲಿಸು|ಶುಭ\s*ರಾತ್ರಿ)/u.test(rawText)
  );
}

/** Warm instant verbal reply when "Hey Milo" is called without a trailing question. */
export function wakeAckPhrase(language: "en" | "kn", preferredName?: string | null): string {
  const name = preferredName?.trim();
  if (language === "kn") {
    return name ? `ಹೌದು ${name}, ಹೇಳಿ!` : "ಹೌದು, ಹೇಳಿ!";
  }
  return name ? `Yes, ${name}! How can I help?` : "Yes! How can I help?";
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
