import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from "expo-audio";
import * as FileSystem from "expo-file-system/legacy";
import { Platform } from "react-native";
import { getApiBaseUrl, uint8ToBase64 } from "./api";

let activePlayer: AudioPlayer | null = null;
let activeWebAudio: HTMLAudioElement | null = null;
let activePlaybackCleanup: (() => void) | null = null;
let unlockedAudioCtx: AudioContext | null = null;
const webSpeechCache = new Map<string, string>();

/**
 * Unlocks Web Audio autoplay permissions during synchronous user tap events (important for iOS Safari).
 */
export function unlockBrowserAudio(): void {
  if (Platform.OS !== "web" || typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!unlockedAudioCtx) {
      unlockedAudioCtx = new AudioCtx();
    }
    if (unlockedAudioCtx.state === "suspended") {
      void unlockedAudioCtx.resume().catch(() => {});
    }
    const buffer = unlockedAudioCtx.createBuffer(1, 1, 22050);
    const src = unlockedAudioCtx.createBufferSource();
    src.buffer = buffer;
    src.connect(unlockedAudioCtx.destination);
    src.start(0);
  } catch {
    // Ignore browser autoplay unlock failures
  }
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
  if (activeWebAudio) {
    try {
      activeWebAudio.pause();
      activeWebAudio.src = "";
    } catch {
      // Ignore web audio cleanup errors
    }
    activeWebAudio = null;
  }
}

async function fetchTtsBase64(text: string, language: "en" | "kn"): Promise<string> {
  const base = await getApiBaseUrl();
  const controller = new AbortController();
  const fetchTimer = setTimeout(() => controller.abort(), 28000);
  let res: Response;
  try {
    res = await fetch(`${base}/api/companion/voice/tts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, language }),
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error("Voice synthesis timed out. Check your backend connection.");
    }
    throw new Error(`Cannot reach voice server at ${base}.`);
  } finally {
    clearTimeout(fetchTimer);
  }

  if (!res.ok) {
    const raw = await res.text().catch(() => "");
    let detail = "";
    try {
      detail = String(JSON.parse(raw)?.detail || "");
    } catch {
      detail = raw.slice(0, 120);
    }
    throw new Error(detail || `TTS unavailable (${res.status})`);
  }

  const buffer = await res.arrayBuffer();
  return uint8ToBase64(new Uint8Array(buffer));
}

function hashTextKey(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

function speechCacheId(cacheKey: string, text: string, language: "en" | "kn"): string {
  const safeKey = cacheKey.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 32);
  const sig = hashTextKey(`${language}:${text.trim()}`);
  return `${safeKey}_${sig}`;
}

function cachedSpeechUri(cacheKey: string, text: string, language: "en" | "kn"): string {
  return `${FileSystem.cacheDirectory || ""}milo_cached_${speechCacheId(cacheKey, text, language)}.mp3`;
}

async function playWebBase64Audio(base64Audio: string): Promise<void> {
  await stopMiloSpeech();
  if (typeof window === "undefined" || typeof window.Audio === "undefined") {
    return;
  }

  const audio = new window.Audio(`data:audio/mpeg;base64,${base64Audio}`);
  activeWebAudio = audio;

  await new Promise<void>((resolve, reject) => {
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const cleanup = () => {
      if (settled) return;
      settled = true;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      audio.onended = null;
      audio.onerror = null;
      audio.onloadedmetadata = null;
      if (activeWebAudio === audio) {
        try {
          audio.pause();
          audio.src = "";
        } catch {
          // Ignore cleanup errors
        }
        activeWebAudio = null;
      }
      activePlaybackCleanup = null;
    };

    activePlaybackCleanup = () => {
      cleanup();
      resolve();
    };

    timer = setTimeout(() => {
      cleanup();
      resolve();
    }, 24000);

    audio.onloadedmetadata = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        if (timer) clearTimeout(timer);
        const safeMs = Math.min(45000, Math.max(2500, Math.ceil((audio.duration + 1.5) * 1000)));
        timer = setTimeout(() => {
          cleanup();
          resolve();
        }, safeMs);
      }
    };

    audio.onended = () => {
      cleanup();
      resolve();
    };

    audio.onerror = () => {
      cleanup();
      reject(new Error("Browser audio playback failed."));
    };

    try {
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.then === "function") {
        void playPromise.catch((err: unknown) => {
          cleanup();
          // Browser blocked autoplay before first tap: resolve gracefully instead of crashing UI
          if (err instanceof Error && err.name === "NotAllowedError") {
            resolve();
            return;
          }
          reject(err instanceof Error ? err : new Error("Browser audio playback failed."));
        });
      }
    } catch (err) {
      cleanup();
      reject(err instanceof Error ? err : new Error("Browser audio playback failed."));
    }
  });
}

export async function preCacheSpeech(
  cacheKey: string,
  text: string,
  language: "en" | "kn" = "en"
): Promise<string | null> {
  const cleaned = text.trim();
  if (!cleaned) return null;

  if (Platform.OS === "web") {
    const webId = speechCacheId(cacheKey, cleaned, language);
    if (webSpeechCache.has(webId)) {
      return webId;
    }
    try {
      const base64Audio = await fetchTtsBase64(cleaned, language);
      webSpeechCache.set(webId, base64Audio);
      return webId;
    } catch {
      return null;
    }
  }

  const targetUri = cachedSpeechUri(cacheKey, cleaned, language);
  try {
    const info = await FileSystem.getInfoAsync(targetUri);
    if (info.exists && (info.size ?? 1) > 400) {
      return targetUri;
    }
    const base64Audio = await fetchTtsBase64(cleaned, language);
    await FileSystem.writeAsStringAsync(targetUri, base64Audio, {
      encoding: FileSystem.EncodingType.Base64,
    });
    return targetUri;
  } catch {
    return null;
  }
}

export async function playAudioUri(outUri: string, deleteAfter = true): Promise<void> {
  await stopMiloSpeech();
  if (Platform.OS !== "web") {
    await setAudioModeAsync({
      allowsRecording: false,
      playsInSilentMode: true,
      shouldRouteThroughEarpiece: false,
      interruptionMode: "doNotMix",
    });
  }

  const player = createAudioPlayer({ uri: outUri });
  activePlayer = player;

  await new Promise<void>((resolve, reject) => {
    let settled = false;
    let hasStartedPlaying = false;
    let adjustedTimeoutForDuration = false;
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
      if (deleteAfter) {
        void FileSystem.deleteAsync(outUri, { idempotent: true }).catch(() => {
          // Ignore cache cleanup errors
        });
      }
    };

    activePlaybackCleanup = () => {
      cleanup();
      resolve();
    };

    timer = setTimeout(() => {
      cleanup();
      resolve();
    }, 22000);

    subscription = player.addListener("playbackStatusUpdate", (status) => {
      if (status.error) {
        cleanup();
        reject(new Error(status.error));
        return;
      }
      if (status.playing) {
        hasStartedPlaying = true;
      }
      if (!adjustedTimeoutForDuration && status.isLoaded && status.duration > 0) {
        adjustedTimeoutForDuration = true;
        if (timer) clearTimeout(timer);
        const safeMs = Math.min(45000, Math.max(2500, Math.ceil((status.duration + 1.5) * 1000)));
        timer = setTimeout(() => {
          cleanup();
          resolve();
        }, safeMs);
      }
      if (
        status.didJustFinish ||
        status.playbackState === "ended" ||
        (hasStartedPlaying &&
          status.isLoaded &&
          !status.playing &&
          status.duration > 0 &&
          status.currentTime >= Math.max(0, status.duration - 0.25))
      ) {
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

async function playTempBase64NativeOrWeb(prefix: string, base64Audio: string): Promise<void> {
  const cleaned = base64Audio.trim();
  if (!cleaned) return;
  if (Platform.OS === "web") {
    await playWebBase64Audio(cleaned);
    return;
  }
  const outUri = `${FileSystem.cacheDirectory || ""}milo_${prefix}_${Date.now()}.mp3`;
  await FileSystem.writeAsStringAsync(outUri, cleaned, {
    encoding: FileSystem.EncodingType.Base64,
  });
  await playAudioUri(outUri, true);
}

export async function playBase64Audio(base64Audio: string): Promise<void> {
  await playTempBase64NativeOrWeb("turn", base64Audio);
}

export async function speakWithElevenLabs(
  text: string,
  language: "en" | "kn" = "en"
): Promise<void> {
  const cleaned = text.trim();
  if (!cleaned) return;
  const base64Audio = await fetchTtsBase64(cleaned, language);
  await playTempBase64NativeOrWeb("tts", base64Audio);
}

export async function playOrFetchCachedSpeech(
  cacheKey: string,
  text: string,
  language: "en" | "kn" = "en"
): Promise<void> {
  const cleaned = text.trim();
  if (!cleaned) return;

  if (Platform.OS === "web") {
    const webId = speechCacheId(cacheKey, cleaned, language);
    let base64Audio = webSpeechCache.get(webId);
    if (!base64Audio) {
      base64Audio = await fetchTtsBase64(cleaned, language);
      webSpeechCache.set(webId, base64Audio);
    }
    await playWebBase64Audio(base64Audio);
    return;
  }

  const targetUri = cachedSpeechUri(cacheKey, cleaned, language);
  try {
    const info = await FileSystem.getInfoAsync(targetUri);
    if (info.exists && (info.size ?? 1) > 400) {
      await playAudioUri(targetUri, false);
      return;
    }
  } catch {
    // Fall through to network fetch if cache check fails
  }
  const base64Audio = await fetchTtsBase64(cleaned, language);
  await FileSystem.writeAsStringAsync(targetUri, base64Audio, {
    encoding: FileSystem.EncodingType.Base64,
  });
  await playAudioUri(targetUri, false);
}
