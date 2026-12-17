import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from "expo-audio";
import * as FileSystem from "expo-file-system/legacy";
import { getApiBaseUrl } from "./api";

let activePlayer: AudioPlayer | null = null;
let activePlaybackCleanup: (() => void) | null = null;

function uint8ToBase64(bytes: Uint8Array): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let result = "";
  let i = 0;
  while (i < bytes.length) {
    const b1 = bytes[i++] ?? 0;
    const has2 = i < bytes.length;
    const b2 = has2 ? bytes[i++] : 0;
    const has3 = i < bytes.length;
    const b3 = has3 ? bytes[i++] : 0;

    const triplet = (b1 << 16) | (b2 << 8) | b3;
    result += chars[(triplet >> 18) & 63];
    result += chars[(triplet >> 12) & 63];
    result += has2 ? chars[(triplet >> 6) & 63] : "=";
    result += has3 ? chars[triplet & 63] : "=";
  }
  return result;
}

export async function stopMiloSpeech(): Promise<void> {
  if (activePlaybackCleanup) {
    const cleanup = activePlaybackCleanup;
    activePlaybackCleanup = null;
    cleanup();
  }
  if (activePlayer) {
    try {
      activePlayer.pause();
      activePlayer.remove();
    } catch {
      // Ignore cleanup errors
    }
    activePlayer = null;
  }
}

export async function speakWithElevenLabs(
  text: string,
  language: "en" | "kn" = "en"
): Promise<void> {
  const cleaned = text.trim();
  if (!cleaned) return;

  await stopMiloSpeech();
  await setAudioModeAsync({
    allowsRecording: false,
    playsInSilentMode: true,
  });

  const base = await getApiBaseUrl();
  const res = await fetch(`${base}/api/companion/voice/tts`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: cleaned, language }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.detail || `TTS unavailable (${res.status})`);
  }

  const buffer = await res.arrayBuffer();
  const base64Audio = uint8ToBase64(new Uint8Array(buffer));
  const outUri = `${FileSystem.cacheDirectory || ""}milo_tts_${Date.now()}.mp3`;

  await FileSystem.writeAsStringAsync(outUri, base64Audio, {
    encoding: FileSystem.EncodingType.Base64,
  });

  const player = createAudioPlayer({ uri: outUri });
  activePlayer = player;

  await new Promise<void>((resolve, reject) => {
    let settled = false;
    let subscription: { remove: () => void } | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const cleanup = () => {
      if (settled) return;
      settled = true;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      try {
        subscription?.remove();
      } catch {
        // Ignore listener removal errors
      }
      subscription = null;
      if (activePlayer === player) {
        try {
          player.pause();
          player.remove();
        } catch {
          // Ignore player cleanup errors
        }
        activePlayer = null;
      }
      activePlaybackCleanup = null;
      void FileSystem.deleteAsync(outUri, { idempotent: true }).catch(() => {
        // Ignore cache cleanup errors
      });
    };

    activePlaybackCleanup = () => {
      cleanup();
      resolve();
    };

    timer = setTimeout(() => {
      cleanup();
      resolve();
    }, 60000);

    subscription = player.addListener("playbackStatusUpdate", (status) => {
      if (status.error) {
        cleanup();
        reject(new Error(status.error));
        return;
      }
      if (status.didJustFinish) {
        cleanup();
        resolve();
      }
    });

    try {
      player.play();
    } catch (err) {
      cleanup();
      reject(err instanceof Error ? err : new Error("Audio playback failed."));
    }
  });
}
