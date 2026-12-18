import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { AppState, Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  getRecordingPermissionsAsync,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
} from "expo-audio";
import * as FileSystem from "expo-file-system/legacy";
import { useRouter } from "expo-router";
import {
  getSavedSeniorId,
  miloApi,
  setSavedSeniorId,
  showAppAlert,
  type ChatResponse,
  type ConversationTurn,
  type OrbExpression,
  type SeniorProfile,
} from "../lib/api";
import {
  playBase64Audio,
  playOrFetchCachedSpeech,
  preCacheSpeech,
  speakWithElevenLabs,
  stopMiloSpeech,
  unlockBrowserAudio,
} from "../lib/audio";

function cleanupRecordedUri(uri: string | null | undefined): void {
  if (!uri) return;
  if (Platform.OS === "web") {
    if (
      uri.startsWith("blob:") &&
      typeof URL !== "undefined" &&
      typeof URL.revokeObjectURL === "function"
    ) {
      try {
        URL.revokeObjectURL(uri);
      } catch {
        // Ignore blob cleanup errors
      }
    }
    return;
  }
  void FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {});
}
import {
  isSleepCommand,
  isWhisperSilenceHallucination,
  MILO_VOICE_RECORDING_OPTIONS,
  parseWakeWord,
  sleepAckPhrase,
  wakeAckPhrase,
} from "../lib/wakeVoice";

export type HandsFreeMode = "off" | "standby" | "conversation";
export type ConversationPhase =
  | "idle"
  | "wake_listening"
  | "listening"
  | "processing"
  | "speaking";

const WAKE_ENABLED_KEY = "milo_wake_enabled";
const MIC_PROMPTED_KEY = "milo_mic_prompted";

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

interface MiloContextValue {
  senior: SeniorProfile | null;
  loadingProfile: boolean;
  language: "en" | "kn";
  orbExpression: OrbExpression;
  orbSpeech: string;
  currentScreen: string;
  hopTrigger: number;
  voiceSpeaking: boolean;
  voiceMode: HandsFreeMode;
  conversationPhase: ConversationPhase;
  micLevel: number;
  wakeWordEnabled: boolean;
  micPermissionGranted: boolean;
  sendingChat: boolean;
  conversationTurns: ConversationTurn[];
  storyCandidate: ChatResponse["story_candidate"];
  safetyResource: string | null;
  refreshProfile: () => Promise<SeniorProfile | null>;
  selectOrCreateSenior: (profile: SeniorProfile) => Promise<void>;
  toggleLanguage: () => Promise<void>;
  setOrbState: (expr: OrbExpression, speech?: string, hop?: boolean) => void;
  walkToScreen: (screen: string) => Promise<void>;
  askMiloJoke: () => Promise<void>;
  speakCurrentSpeech: (overrideText?: string, silentOnMissingKey?: boolean) => Promise<void>;
  sendChatTurn: (text: string, isJokeReq?: boolean) => Promise<void>;
  loadChatHistory: () => Promise<void>;
  clearStoryCandidate: () => void;
  toggleWakeWord: () => Promise<void>;
  startConversation: (options?: { greet?: boolean; navigateToChat?: boolean }) => Promise<void>;
  stopActiveVoice: (returnToStandby?: boolean, preserveSpeech?: boolean) => Promise<void>;
  submitOrInterruptVoice: () => Promise<void>;
  handleChatFocus: () => void;
  handleChatBlur: () => void;
  triggerSOS: () => Promise<void>;
}

const MiloContext = createContext<MiloContextValue | null>(null);

export function MiloProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const recorder = useAudioRecorder(MILO_VOICE_RECORDING_OPTIONS);

  const [senior, setSenior] = useState<SeniorProfile | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [language, setLanguage] = useState<"en" | "kn">("en");
  const [orbExpression, setOrbExpression] = useState<OrbExpression>("calm");
  const [orbSpeech, setOrbSpeech] = useState(
    'Say "Hey Milo" anytime to talk hands-free, or tap Voice to hear me.'
  );
  const [currentScreen, setCurrentScreen] = useState("home");
  const [hopTrigger, setHopTrigger] = useState(0);
  const [voiceSpeaking, setVoiceSpeaking] = useState(false);

  const [voiceMode, setVoiceModeState] = useState<HandsFreeMode>("off");
  const [conversationPhase, setConversationPhase] = useState<ConversationPhase>("idle");
  const [micLevel, setMicLevel] = useState(0);
  const [wakeWordEnabled, setWakeWordEnabled] = useState(true);
  const [micPermissionGranted, setMicPermissionGranted] = useState(false);
  const [sendingChat, setSendingChat] = useState(false);
  const [conversationTurns, setConversationTurns] = useState<ConversationTurn[]>([]);
  const [storyCandidate, setStoryCandidate] = useState<ChatResponse["story_candidate"]>(null);
  const [safetyResource, setSafetyResource] = useState<string | null>(null);
  const [appActive, setAppActive] = useState(true);
  const [loopTick, setLoopTick] = useState(0);

  // Refs prevent stale closures inside the continuous VAD capture loop
  const seniorRef = useRef<SeniorProfile | null>(null);
  const languageRef = useRef<"en" | "kn">("en");
  const orbSpeechRef = useRef(orbSpeech);
  const currentScreenRef = useRef("home");
  const voiceModeRef = useRef<HandsFreeMode>("off");
  const wakeEnabledRef = useRef(true);
  const micPermissionRef = useRef(false);
  const appActiveRef = useRef(true);
  const speakingRef = useRef(false);
  const processingRef = useRef(false);
  const speechSeqRef = useRef(0);
  const loopGenRef = useRef(0);
  const manualForceSubmitRef = useRef(false);
  const idleConvoWindowsRef = useRef(0);
  const standbyErrorsRef = useRef(0);

  seniorRef.current = senior;
  languageRef.current = language;
  orbSpeechRef.current = orbSpeech;
  currentScreenRef.current = currentScreen;
  voiceModeRef.current = voiceMode;
  wakeEnabledRef.current = wakeWordEnabled;
  micPermissionRef.current = micPermissionGranted;
  appActiveRef.current = appActive;

  const setVoiceMode = useCallback((next: HandsFreeMode) => {
    voiceModeRef.current = next;
    setVoiceModeState(next);
    if (next === "conversation") {
      idleConvoWindowsRef.current = 0;
    }
  }, []);

  const stopRecorderSafely = useCallback(
    async (deleteRecordedFile = true): Promise<string | null> => {
      try {
        const status = recorder.getStatus();
        const beforeUrl = recorder.uri || status.url;
        if (status.isRecording) {
          await recorder.stop();
          if (!deleteRecordedFile) {
            await sleep(45);
          }
        }
        const postUrl = recorder.uri || recorder.getStatus().url || beforeUrl;
        const hasScheme =
          postUrl &&
          (postUrl.startsWith("file://") ||
            postUrl.startsWith("content://") ||
            postUrl.startsWith("blob:"));
        const normalized = postUrl && !hasScheme ? `file://${postUrl}` : postUrl;
        if (deleteRecordedFile && normalized) {
          cleanupRecordedUri(normalized);
          return null;
        }
        return normalized || null;
      } catch {
        return null;
      }
    },
    [recorder]
  );

  const loadChatHistory = useCallback(async (targetSeniorId?: string) => {
    const sid = targetSeniorId || seniorRef.current?.id;
    if (!sid) return;
    try {
      const list = await miloApi.chatHistory(sid);
      setConversationTurns(list);
    } catch {
      // Preserve last loaded turns if offline
    }
  }, []);

  const refreshProfile = useCallback(async (): Promise<SeniorProfile | null> => {
    setLoadingProfile(true);
    try {
      const savedId = await getSavedSeniorId();
      if (savedId) {
        try {
          const found = await miloApi.getSenior(savedId);
          setSenior(found);
          seniorRef.current = found;
          const nextLang = found.preferred_language === "kn" ? "kn" : "en";
          setLanguage(nextLang);
          languageRef.current = nextLang;
          void loadChatHistory(found.id);
          return found;
        } catch {
          // Saved ID may not exist on a fresh database; check existing profiles
        }
      }
      // On Web, each new visitor starts on Onboarding instead of inheriting someone else's DB profile
      if (Platform.OS === "web") {
        setSenior(null);
        seniorRef.current = null;
        return null;
      }
      const list = await miloApi.listSeniors();
      if (list.length > 0) {
        await setSavedSeniorId(list[0].id);
        setSenior(list[0]);
        seniorRef.current = list[0];
        const nextLang = list[0].preferred_language === "kn" ? "kn" : "en";
        setLanguage(nextLang);
        languageRef.current = nextLang;
        void loadChatHistory(list[0].id);
        return list[0];
      }
      setSenior(null);
      seniorRef.current = null;
      return null;
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Cannot reach MILO backend. Make sure the server is running.";
      setOrbSpeech(msg);
      return null;
    } finally {
      setLoadingProfile(false);
    }
  }, [loadChatHistory]);

  useEffect(() => {
    void refreshProfile();
  }, [refreshProfile]);

  useEffect(() => {
    if (!senior) return;
    const ack = wakeAckPhrase(language, senior.preferred_name);
    void preCacheSpeech(`wake_${language}`, ack, language);
  }, [language, senior]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      const active = state === "active";
      appActiveRef.current = active;
      setAppActive(active);
      if (!active) {
        loopGenRef.current += 1;
        void stopRecorderSafely(true);
        setMicLevel(0);
        setConversationPhase("idle");
      } else {
        setLoopTick((n) => n + 1);
      }
    });
    return () => sub.remove();
  }, [stopRecorderSafely]);

  // Initialize hands-free wake preference & microphone readiness once profile is ready
  useEffect(() => {
    if (!senior) return;
    let cancelled = false;
    const initWake = async () => {
      const storedPref = await AsyncStorage.getItem(WAKE_ENABLED_KEY);
      const wantWake = storedPref !== "false";
      if (!cancelled) {
        setWakeWordEnabled(wantWake);
        wakeEnabledRef.current = wantWake;
      }

      let granted = false;
      if (Platform.OS === "web") {
        // Check silently without triggering an unprompted getUserMedia dialog on initial page load
        try {
          if (typeof navigator !== "undefined" && navigator.permissions?.query) {
            const status = await navigator.permissions.query({
              name: "microphone" as PermissionName,
            });
            granted = status.state === "granted";
          }
        } catch {
          granted = false;
        }
      } else {
        const perm = await getRecordingPermissionsAsync();
        granted = perm.granted;
        if (!granted && wantWake && perm.canAskAgain) {
          const alreadyPrompted = await AsyncStorage.getItem(MIC_PROMPTED_KEY);
          if (!alreadyPrompted) {
            await AsyncStorage.setItem(MIC_PROMPTED_KEY, "true");
            const req = await requestRecordingPermissionsAsync();
            granted = req.granted;
          }
        }
      }
      if (cancelled) return;
      setMicPermissionGranted(granted);

      if (granted && wantWake && voiceModeRef.current === "off") {
        setVoiceMode("standby");
        setLoopTick((n) => n + 1);
      }
    };
    void initWake();
    return () => {
      cancelled = true;
    };
  }, [senior, setVoiceMode]);

  const selectOrCreateSenior = useCallback(
    async (profile: SeniorProfile) => {
      await setSavedSeniorId(profile.id);
      setSenior(profile);
      seniorRef.current = profile;
      const nextLang = profile.preferred_language === "kn" ? "kn" : "en";
      setLanguage(nextLang);
      languageRef.current = nextLang;
      void loadChatHistory(profile.id);
    },
    [loadChatHistory]
  );

  const setOrbState = useCallback(
    (expr: OrbExpression, speech?: string, hop = false) => {
      setOrbExpression(expr);
      if (speech !== undefined) setOrbSpeech(speech);
      if (hop) setHopTrigger((n) => n + 1);
    },
    []
  );

  const runManagedPlayback = useCallback(
    async (
      speechText: string,
      playTask: () => Promise<void>,
      silentOnMissingKey = false
    ) => {
      const target = speechText.trim();
      if (!target) return;

      const seq = ++speechSeqRef.current;
      loopGenRef.current += 1;
      speakingRef.current = true;
      setVoiceSpeaking(true);
      setMicLevel(0);
      setConversationPhase("speaking");
      setOrbExpression((prev) => (prev === "laugh" || prev === "care" ? prev : "listen"));

      // Release recorder cleanly before speaking so output uses loud main speaker without echo
      await stopRecorderSafely(true);

      try {
        await playTask();
      } catch (err) {
        if (seq !== speechSeqRef.current) return;
        const msg = err instanceof Error ? err.message : "Voice playback unavailable.";
        if (!silentOnMissingKey || !msg.includes("ELEVENLABS_API_KEY")) {
          if (voiceModeRef.current === "off") {
            showAppAlert("Voice Playback", msg);
          } else {
            setOrbSpeech(`${target}\n(Voice error: ${msg})`);
          }
        }
      } finally {
        if (seq === speechSeqRef.current) {
          await sleep(450);
          speakingRef.current = false;
          setVoiceSpeaking(false);
          setOrbExpression((prev) => (prev === "care" ? "care" : "calm"));
          if (!processingRef.current && voiceModeRef.current === "conversation") {
            setConversationPhase("listening");
          } else if (!processingRef.current) {
            setConversationPhase(
              voiceModeRef.current === "standby" ? "wake_listening" : "idle"
            );
          }
          setLoopTick((n) => n + 1);
        }
      }
    },
    [stopRecorderSafely]
  );

  const speakCurrentSpeech = useCallback(
    async (overrideText?: string, silentOnMissingKey = false) => {
      unlockBrowserAudio();
      const target = (overrideText || orbSpeechRef.current).trim();
      await runManagedPlayback(
        target,
        () => speakWithElevenLabs(target, languageRef.current),
        silentOnMissingKey
      );
    },
    [runManagedPlayback]
  );

  const speakBase64Reply = useCallback(
    async (speechText: string, base64Audio: string | null) => {
      await runManagedPlayback(
        speechText,
        () =>
          base64Audio
            ? playBase64Audio(base64Audio)
            : speakWithElevenLabs(speechText, languageRef.current),
        true
      );
    },
    [runManagedPlayback]
  );

  const speakCachedWakeGreeting = useCallback(
    async (speechText: string) => {
      await runManagedPlayback(
        speechText,
        () =>
          playOrFetchCachedSpeech(
            `wake_${languageRef.current}`,
            speechText,
            languageRef.current
          ),
        true
      );
    },
    [runManagedPlayback]
  );

  const sendChatTurn = useCallback(
    async (textToSend: string, isJokeReq = false) => {
      unlockBrowserAudio();
      const clean = textToSend.trim();
      if (!clean) return;
      const autoJoke =
        isJokeReq || /\b(?:joke|funny|laugh)\b|ತಮಾಷೆ|ಹಾಸ್ಯ|ನಗು/i.test(clean);

      // Cancel any active background voice loop cleanly so typed chat / joke taps never get dropped
      loopGenRef.current += 1;
      speechSeqRef.current += 1;
      await stopMiloSpeech();
      speakingRef.current = false;
      setVoiceSpeaking(false);

      let activeSenior = seniorRef.current;
      if (!activeSenior) {
        activeSenior = await refreshProfile();
      }
      if (!activeSenior) {
        setOrbState(
          "care",
          languageRef.current === "kn"
            ? "ಬ್ಯಾಕ್‌ಎಂಡ್ ಸರ್ವರ್‌ಗೆ ಸಂಪರ್ಕಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಸರ್ವರ್ ಪರಿಶೀಲಿಸಿ."
            : "I couldn't connect to the backend yet. Please check that the server is running and reload."
        );
        return;
      }

      loopGenRef.current += 1;
      processingRef.current = true;
      setSendingChat(true);
      setConversationPhase("processing");
      setMicLevel(0);
      await stopRecorderSafely(true);

      const optimisticTurn: ConversationTurn = {
        id: `local-${Date.now()}`,
        role: "user",
        content: clean,
        language: languageRef.current,
        screen_context: currentScreenRef.current,
        orb_expression: "listen",
        is_joke: false,
        safety_flagged: false,
        created_at: new Date().toISOString(),
      };
      setConversationTurns((prev) => [...prev, optimisticTurn]);

      setOrbState(
        "think",
        languageRef.current === "kn"
          ? autoJoke
            ? "ನಿಮಗಾಗಿ ಒಂದು ಹೊಸ ತಮಾಷೆ ತರುತ್ತಿದ್ದೇನೆ..."
            : "ಯೋಚಿಸುತ್ತಿದ್ದೇನೆ..."
          : autoJoke
          ? "Finding a fun joke for you..."
          : "Thinking...",
        false
      );

      try {
        const res = await miloApi.chat({
          senior_id: activeSenior.id,
          message: clean,
          language: languageRef.current,
          screen_context: currentScreenRef.current,
          request_joke: autoJoke,
        });

        setOrbState(res.orb_expression || "calm", res.reply, res.is_joke);
        setStoryCandidate(res.story_candidate);
        if (res.safety_triggered && res.support_resource) {
          setSafetyResource(res.support_resource);
        }
        void loadChatHistory(activeSenior.id);
        // Set speaking lock BEFORE clearing processing lock so VAD never restarts prematurely
        speakingRef.current = true;
        processingRef.current = false;
        setSendingChat(false);
        await speakCurrentSpeech(res.reply, true);
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : "Could not reach MILO AI backend right now.";
        setOrbState("care", msg);
      } finally {
        processingRef.current = false;
        setSendingChat(false);
        if (!speakingRef.current) {
          setLoopTick((n) => n + 1);
        }
      }
    },
    [loadChatHistory, refreshProfile, setOrbState, speakCurrentSpeech, stopRecorderSafely]
  );

  const askMiloJoke = useCallback(async () => {
    const prompt =
      languageRef.current === "kn"
        ? "ದೈನಂದಿನ ಜೀವನ, ಆಹಾರ, ಕಾಫಿ, ಪ್ರಯಾಣ ಅಥವಾ ಕುಟುಂಬದ ಬಗ್ಗೆ ಒಂದು ಹೊಸ ನಗುವಿನ ತಮಾಷೆ ಹೇಳಿ!"
        : "Tell me a short, genuinely funny joke about everyday life, food, coffee, family, or travel!";
    await sendChatTurn(prompt, true);
  }, [sendChatTurn]);

  const walkToScreen = useCallback(
    async (screen: string) => {
      const isVoiceBusy = () =>
        voiceModeRef.current === "conversation" ||
        processingRef.current ||
        speakingRef.current;

      setCurrentScreen(screen);
      currentScreenRef.current = screen;
      setHopTrigger((n) => n + 1);
      if (isVoiceBusy()) {
        return;
      }
      setOrbExpression("hop");

      const activeSenior = seniorRef.current;
      if (!activeSenior) return;
      try {
        const res = await miloApi.walkthrough(activeSenior.id, screen, languageRef.current);
        if (!isVoiceBusy()) {
          setOrbSpeech(res.guidance);
          setTimeout(() => {
            if (!speakingRef.current && !processingRef.current) {
              setOrbExpression(res.orb_expression === "hop" ? "calm" : res.orb_expression);
            }
          }, 700);
        }
      } catch {
        setTimeout(() => {
          if (!speakingRef.current && !processingRef.current) {
            setOrbExpression("calm");
          }
        }, 600);
      }
    },
    []
  );

  const toggleLanguage = useCallback(async () => {
    unlockBrowserAudio();
    const nextLang: "en" | "kn" = languageRef.current === "en" ? "kn" : "en";
    setLanguage(nextLang);
    languageRef.current = nextLang;
    const activeSenior = seniorRef.current;
    if (activeSenior) {
      try {
        const updated = await miloApi.updateSenior(activeSenior.id, {
          preferred_language: nextLang,
        });
        setSenior(updated);
        seniorRef.current = updated;
      } catch {
        // Local toggle still updates UI language cleanly
      }
    }
    const line =
      nextLang === "kn"
        ? "ಭಾಷೆಯನ್ನು ಕನ್ನಡಕ್ಕೆ ಬದಲಾಯಿಸಲಾಗಿದೆ! ಈಗ ಕನ್ನಡದಲ್ಲಿ ಮಾತನಾಡಿ."
        : "Switched to English! How can I brighten your day?";
    setOrbState("hop", line, true);
    void speakCurrentSpeech(line, true);
  }, [setOrbState, speakCurrentSpeech]);

  const ensureMicPermission = useCallback(async (): Promise<boolean> => {
    unlockBrowserAudio();
    if (
      Platform.OS === "web" &&
      typeof window !== "undefined" &&
      !window.isSecureContext
    ) {
      const msg =
        "Microphone access in browsers requires HTTPS (or localhost). Open the HTTPS link to talk with MILO.";
      setOrbState("care", msg);
      showAppAlert("HTTPS Required for Microphone", msg);
      return false;
    }
    const perm = await requestRecordingPermissionsAsync();
    setMicPermissionGranted(perm.granted);
    if (!perm.granted) {
      const msg =
        'Please allow microphone access in your browser/device settings so you can say "Hey Milo" and talk naturally.';
      setOrbState("care", msg);
      showAppAlert("Microphone Permission Needed", msg);
      return false;
    }
    return true;
  }, [setOrbState]);

  const toggleWakeWord = useCallback(async () => {
    if (wakeEnabledRef.current && voiceModeRef.current !== "off") {
      await AsyncStorage.setItem(WAKE_ENABLED_KEY, "false");
      setWakeWordEnabled(false);
      wakeEnabledRef.current = false;
      loopGenRef.current += 1;
      setVoiceMode("off");
      setConversationPhase("idle");
      setMicLevel(0);
      await stopMiloSpeech();
      await stopRecorderSafely(true);
      setOrbState(
        "calm",
        languageRef.current === "kn"
          ? 'ಹ್ಯಾಂಡ್ಸ್-ಫ್ರೀ ಆಲಿಸುವಿಕೆ ವಿರಾಮದಲ್ಲಿದೆ. ಬೇಕಾದಾಗ "ಹೇ ಮಿಲೋ" ಒತ್ತಿ.'
          : 'Hands-free listening paused. Tap "Hey Milo" anytime to turn it back on.'
      );
      return;
    }

    const granted = await ensureMicPermission();
    if (!granted) return;

    await AsyncStorage.setItem(WAKE_ENABLED_KEY, "true");
    setWakeWordEnabled(true);
    wakeEnabledRef.current = true;
    setVoiceMode("standby");
    setOrbState(
      "listen",
      languageRef.current === "kn"
        ? '"ಹೇ ಮಿಲೋ" ಎಂದು ಕರೆಯಲು ಕಾಯುತ್ತಿದ್ದೇನೆ!'
        : 'Listening for "Hey Milo" — just call my name anytime!',
      true
    );
    setLoopTick((n) => n + 1);
  }, [ensureMicPermission, setOrbState, setVoiceMode, stopRecorderSafely]);

  const startConversation = useCallback(
    async (options?: { greet?: boolean; navigateToChat?: boolean }) => {
      const granted = await ensureMicPermission();
      if (!granted) return;

      micPermissionRef.current = true;
      await AsyncStorage.setItem(WAKE_ENABLED_KEY, "true");
      setWakeWordEnabled(true);
      wakeEnabledRef.current = true;

      if (options?.navigateToChat) {
        router.push("/(tabs)/chat");
      }

      setVoiceMode("conversation");
      if (options?.greet) {
        const ack = wakeAckPhrase(languageRef.current, seniorRef.current?.preferred_name);
        setOrbState("hop", ack, true);
        await speakCachedWakeGreeting(ack);
      } else {
        setOrbState(
          "listen",
          languageRef.current === "kn"
            ? "ನಾನು ಕೇಳಿಸಿಕೊಳ್ಳುತ್ತಿದ್ದೇನೆ — ಸಹಜವಾಗಿ ಮಾತನಾಡಿ."
            : "I'm listening — speak naturally and pause when done.",
          false
        );
        setConversationPhase("listening");
        setLoopTick((n) => n + 1);
      }
    },
    [ensureMicPermission, router, setOrbState, setVoiceMode, speakCachedWakeGreeting]
  );

  const stopActiveVoice = useCallback(
    async (returnToStandby = false, preserveSpeech = false) => {
      loopGenRef.current += 1;
      manualForceSubmitRef.current = false;
      await stopMiloSpeech();
      await stopRecorderSafely(true);
      speakingRef.current = false;
      processingRef.current = false;
      setVoiceSpeaking(false);
      setSendingChat(false);
      setMicLevel(0);
      const nextMode: HandsFreeMode =
        returnToStandby && wakeEnabledRef.current && micPermissionRef.current
          ? "standby"
          : "off";
      setVoiceMode(nextMode);
      setConversationPhase(nextMode === "standby" ? "wake_listening" : "idle");
      if (!preserveSpeech) {
        setOrbState(
          "calm",
          nextMode === "standby"
            ? languageRef.current === "kn"
              ? 'ಸ್ಟ್ಯಾಂಡ್‌ಬೈನಲ್ಲಿದ್ದೇನೆ — ಬೇಕಾದಾಗ "ಹೇ ಮಿಲೋ" ಎನ್ನಿ.'
              : 'On standby — just say "Hey Milo" whenever you want to talk.'
            : languageRef.current === "kn"
            ? "ಧ್ವನಿ ವಿರಾಮದಲ್ಲಿದೆ — ಮಾತನಾಡಲು ಮೈಕ್ ಒತ್ತಿ."
            : "Voice paused — tap Mic anytime to talk."
        );
      } else {
        setOrbExpression("calm");
      }
      if (nextMode === "standby") {
        setLoopTick((n) => n + 1);
      }
    },
    [setOrbState, setVoiceMode, stopRecorderSafely]
  );

  const submitOrInterruptVoice = useCallback(async () => {
    if (speakingRef.current) {
      await stopMiloSpeech();
      speakingRef.current = false;
      setVoiceSpeaking(false);
      if (voiceModeRef.current === "conversation") {
        setConversationPhase("listening");
        setLoopTick((n) => n + 1);
      }
      return;
    }

    if (voiceModeRef.current === "conversation" && !processingRef.current) {
      manualForceSubmitRef.current = true;
      return;
    }

    await startConversation({ greet: false });
  }, [startConversation]);

  const handleChatFocus = useCallback(() => {
    void loadChatHistory();
    if (
      micPermissionRef.current &&
      wakeEnabledRef.current &&
      voiceModeRef.current === "standby"
    ) {
      setVoiceMode("conversation");
      setOrbState(
        "listen",
        languageRef.current === "kn"
          ? "ನಾನು ಕೇಳಿಸಿಕೊಳ್ಳುತ್ತಿದ್ದೇನೆ — ಸಹಜವಾಗಿ ಮಾತನಾಡಿ."
          : "I'm listening — speak naturally and pause when done.",
        false
      );
      setConversationPhase("listening");
      setLoopTick((n) => n + 1);
    }
  }, [loadChatHistory, setOrbState, setVoiceMode]);

  const handleChatBlur = useCallback(() => {
    // Keep active voice conversation live when navigating across Home, Check-in, Memories, Games, and You
  }, []);

  // Unified Continuous VAD Capture Loop (Wake Standby & Active Human Conversation)
  useEffect(() => {
    const mode = voiceMode;
    if (
      !senior ||
      !appActive ||
      !micPermissionGranted ||
      mode === "off" ||
      speakingRef.current ||
      processingRef.current
    ) {
      if (mode === "off" && !speakingRef.current && !processingRef.current) {
        setConversationPhase("idle");
        setMicLevel(0);
      }
      return;
    }

    const gen = ++loopGenRef.current;
    let pollTimer: ReturnType<typeof setInterval> | null = null;
    let loopRunning = true;

    const clearTimer = () => {
      if (pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
    };

    const runCycle = async () => {
      if (!loopRunning || gen !== loopGenRef.current) return;

      await stopRecorderSafely(true);
      if (!loopRunning || gen !== loopGenRef.current) return;

      try {
        if (Platform.OS !== "web") {
          await setAudioModeAsync({
            allowsRecording: true,
            playsInSilentMode: true,
            interruptionMode: "doNotMix",
          });
        }
        await recorder.prepareToRecordAsync(MILO_VOICE_RECORDING_OPTIONS);
        if (!loopRunning || gen !== loopGenRef.current) return;
        recorder.record();
      } catch {
        // Retry cleanly on next tick if audio hardware is settling
        await sleep(500);
        if (loopRunning && gen === loopGenRef.current) {
          setLoopTick((n) => n + 1);
        }
        return;
      }

      setConversationPhase(mode === "conversation" ? "listening" : "wake_listening");
      manualForceSubmitRef.current = false;

      let ambientDb: number | null = null;
      let speechPeakDb = -60;
      let speechActive = false;
      let voicedFrames = 0;
      let lastSpeechAt = Date.now();
      let noMeterPolls = 0;
      let finishing = false;

      pollTimer = setInterval(() => {
        if (finishing) return;
        if (!loopRunning || gen !== loopGenRef.current) {
          clearTimer();
          return;
        }

        const st = recorder.getStatus();
        if (!st.isRecording) return;

        const now = Date.now();
        const meter = st.metering;

        if (typeof meter === "number") {
          noMeterPolls = 0;
          const levelNorm = Math.max(0, Math.min(1, (meter + 58) / 42));
          setMicLevel(levelNorm);

          // Skip initial 220ms focus/tap settle transient before detecting speech
          if (st.durationMillis < 220) {
            ambientDb = ambientDb === null ? meter : ambientDb * 0.7 + meter * 0.3;
          } else if (!speechActive) {
            ambientDb = ambientDb === null ? meter : ambientDb * 0.85 + meter * 0.15;
            const minRiseDb = mode === "conversation" ? 9.0 : 7.5;
            const requiredFrames = mode === "conversation" ? 3 : 2;
            const startThreshold = Math.min(-10, ambientDb + minRiseDb);
            if (meter > startThreshold) {
              voicedFrames += 1;
              speechPeakDb = Math.max(speechPeakDb, meter);
              lastSpeechAt = now;
              if (voicedFrames >= requiredFrames) {
                speechActive = true;
              }
            } else {
              voicedFrames = 0;
            }
          } else {
            speechPeakDb = Math.max(speechPeakDb, meter);
            const stopThreshold = Math.max((ambientDb ?? -45) + 5.0, speechPeakDb - 14);
            if (meter > stopThreshold) {
              lastSpeechAt = now;
            }
          }
        } else {
          noMeterPolls += 1;
        }

        const forcedSubmit = manualForceSubmitRef.current;
        if (forcedSubmit) {
          manualForceSubmitRef.current = false;
        }

        // Handle standby vs active conversation end-of-utterance windows
        let action: "recycle" | "transcribe" | null = null;

        if (forcedSubmit && st.durationMillis >= 350) {
          action = "transcribe";
        } else if (mode === "standby") {
          if (
            speechActive &&
            st.durationMillis >= 450 &&
            (now - lastSpeechAt >= 520 || st.durationMillis >= 4200)
          ) {
            action = "transcribe";
          } else if (noMeterPolls >= 16 && st.durationMillis >= 2600) {
            // Fallback for Android devices where hardware metering isn't reported
            action = "transcribe";
          } else if (!speechActive && st.durationMillis >= 2400) {
            action = "recycle";
          }
        } else {
          // Active conversation mode: allow 900ms natural pause so sentences are never cut in half
          if (
            speechActive &&
            st.durationMillis >= 600 &&
            (now - lastSpeechAt >= 900 || st.durationMillis >= 9000)
          ) {
            action = "transcribe";
          } else if (noMeterPolls >= 22 && st.durationMillis >= 3200) {
            // Fallback for Android devices where hardware metering is unavailable
            action = "transcribe";
          } else if (!speechActive && st.durationMillis >= 7000) {
            action = "recycle";
          }
        }

        if (!action) return;

        finishing = true;
        clearTimer();
        setMicLevel(0);

        void (async () => {
          if (action === "recycle") {
            await stopRecorderSafely(true);
            if (!loopRunning || gen !== loopGenRef.current) return;
            if (mode === "conversation") {
              idleConvoWindowsRef.current += 1;
              if (idleConvoWindowsRef.current >= 4) {
                idleConvoWindowsRef.current = 0;
                setVoiceMode("standby");
                setOrbState(
                  "calm",
                  languageRef.current === "kn"
                    ? 'ನಾನು ಸ್ಟ್ಯಾಂಡ್‌ಬೈಗೆ ಮರಳಿದ್ದೇನೆ — ಮತ್ತೆ ಮಾತನಾಡಲು "ಹೇ ಮಿಲೋ" ಎನ್ನಿ.'
                    : 'I stepped back to standby — say "Hey Milo" anytime to keep talking!'
                );
                return;
              }
            }
            setLoopTick((n) => n + 1);
            return;
          }

          const uri = await stopRecorderSafely(false);
          if (!uri || !loopRunning || gen !== loopGenRef.current) {
            cleanupRecordedUri(uri);
            return;
          }

          if (mode === "standby") {
            let transcript = "";
            try {
              // Pin English in standby EN mode to avoid Malay/Vietnamese noise hallucinations; auto-detect in KN for bilingual wake
              const standbyLang = languageRef.current === "en" ? "en" : undefined;
              const stt = await miloApi.transcribeAudio(uri, standbyLang);
              transcript = (stt.text || "").trim();
              standbyErrorsRef.current = 0;
            } catch (err) {
              transcript = "";
              standbyErrorsRef.current += 1;
              if (standbyErrorsRef.current === 3) {
                const msg =
                  err instanceof Error ? err.message : "Voice standby connection issue.";
                setOrbSpeech(msg);
              }
            } finally {
              cleanupRecordedUri(uri);
            }

            if (!loopRunning || gen !== loopGenRef.current) return;

            if (isWhisperSilenceHallucination(transcript)) {
              setLoopTick((n) => n + 1);
              return;
            }

            const wake = parseWakeWord(transcript);
            if (!wake.matched) {
              setLoopTick((n) => n + 1);
              return;
            }

            // WAKE TRIGGERED! Stay right on the current screen so MILO talks & listens on every page
            idleConvoWindowsRef.current = 0;
            setVoiceMode("conversation");

            if (wake.command.length >= 2 && !isWhisperSilenceHallucination(wake.command)) {
              await sendChatTurn(wake.command, false);
            } else {
              const ack = wakeAckPhrase(
                languageRef.current,
                seniorRef.current?.preferred_name
              );
              setOrbState("hop", ack, true);
              await speakCachedWakeGreeting(ack);
            }
            return;
          }

          // Active human-like conversation: single round-trip (STT -> LLM -> TTS base64)
          const activeSenior = seniorRef.current;
          if (!activeSenior) {
            cleanupRecordedUri(uri);
            setLoopTick((n) => n + 1);
            return;
          }

          const priorSpeech = orbSpeechRef.current;
          processingRef.current = true;
          setSendingChat(true);
          setConversationPhase("processing");
          setOrbState(
            "think",
            languageRef.current === "kn" ? "ಯೋಚಿಸುತ್ತಿದ್ದೇನೆ..." : "Thinking...",
            false
          );

          try {
            const res = await miloApi.converseVoice(uri, {
              senior_id: activeSenior.id,
              language: languageRef.current,
              screen_context: currentScreenRef.current,
            });
            if (!loopRunning || gen !== loopGenRef.current) return;

            const cleanTranscript = (res.transcript || "").trim();
            if (!cleanTranscript || isWhisperSilenceHallucination(cleanTranscript)) {
              setOrbState("listen", priorSpeech, false);
              processingRef.current = false;
              setSendingChat(false);
              setConversationPhase("listening");
              setLoopTick((n) => n + 1);
              return;
            }

            idleConvoWindowsRef.current = 0;
            if (res.is_sleep || isSleepCommand(cleanTranscript)) {
              const bye =
                res.reply ||
                sleepAckPhrase(languageRef.current, seniorRef.current?.preferred_name);
              setVoiceMode(wakeEnabledRef.current ? "standby" : "off");
              setOrbState("calm", bye, false);
              speakingRef.current = true;
              processingRef.current = false;
              setSendingChat(false);
              await speakBase64Reply(bye, res.audio_base64);
              return;
            }

            const nowIso = new Date().toISOString();
            setConversationTurns((prev) => [
              ...prev,
              {
                id: `voice-u-${Date.now()}`,
                role: "user",
                content: cleanTranscript,
                language: languageRef.current,
                screen_context: currentScreenRef.current,
                orb_expression: "listen",
                is_joke: false,
                safety_flagged: res.safety_triggered,
                created_at: nowIso,
              },
              {
                id: res.turn_id || `voice-a-${Date.now()}`,
                role: "assistant",
                content: res.reply,
                language: languageRef.current,
                screen_context: currentScreenRef.current,
                orb_expression: res.orb_expression || "calm",
                is_joke: res.is_joke,
                safety_flagged: res.safety_triggered,
                created_at: nowIso,
              },
            ]);
            setOrbState(res.orb_expression || "calm", res.reply, res.is_joke);
            setStoryCandidate(res.story_candidate);
            if (res.safety_triggered && res.support_resource) {
              setSafetyResource(res.support_resource);
            }
            void loadChatHistory(activeSenior.id);

            speakingRef.current = true;
            processingRef.current = false;
            setSendingChat(false);
            await speakBase64Reply(res.reply, res.audio_base64);
          } catch (err) {
            if (!loopRunning || gen !== loopGenRef.current) return;
            const msg =
              err instanceof Error ? err.message : "Could not reach MILO AI backend.";
            setOrbState("care", msg);
            processingRef.current = false;
            setSendingChat(false);
            setConversationPhase("listening");
            setLoopTick((n) => n + 1);
          } finally {
            cleanupRecordedUri(uri);
          }
        })();
      }, 110);
    };

    void runCycle();

    return () => {
      loopRunning = false;
      clearTimer();
      setMicLevel(0);
      void stopRecorderSafely(true);
    };
  }, [
    voiceMode,
    loopTick,
    senior,
    appActive,
    micPermissionGranted,
    loadChatHistory,
    recorder,
    router,
    sendChatTurn,
    setOrbState,
    setVoiceMode,
    speakBase64Reply,
    speakCachedWakeGreeting,
    stopRecorderSafely,
  ]);

  const triggerSOS = useCallback(async () => {
    const activeSenior = seniorRef.current;
    if (!activeSenior) return;
    const isKn = languageRef.current === "kn";
    try {
      const res = await miloApi.triggerSOS(activeSenior.id);
      setOrbState(
        "care",
        isKn
          ? `ನಿಮ್ಮ ಕುಟುಂಬಕ್ಕೆ ಎಸ್‌ಒಎಸ್ ಎಚ್ಚರಿಕೆ ಕಳುಹಿಸಲಾಗಿದೆ! ಸಹಾಯವಾಣಿ: ${res.support_resource}`
          : `SOS alert sent to your family! Support: ${res.support_resource}`,
        true
      );
      showAppAlert(
        isKn ? "ತುರ್ತು ಎಸ್‌ಒಎಸ್ ಕಳುಹಿಸಲಾಗಿದೆ" : "Emergency SOS Sent",
        isKn
          ? `ಕುಟುಂಬದವರಿಗೆ ತಿಳಿಸಲಾಗಿದೆ.\n\nಸಹಾಯವಾಣಿ:\n${res.support_resource}`
          : `Caregivers have been alerted.\n\nSupport Resource:\n${res.support_resource}`
      );
    } catch (err) {
      showAppAlert(
        isKn ? "ತುರ್ತು ಸಹಾಯವಾಣಿ" : "Emergency Helpline",
        isKn
          ? `ಸರ್ವರ್ ಸಂಪರ್ಕಿಸಲಾಗಲಿಲ್ಲ (${
              err instanceof Error ? err.message : "offline"
            }).\n\nದಯವಿಟ್ಟು 112 (ತುರ್ತು) ಅಥವಾ 14416 (ಟೆಲಿ-ಮನಸ್) ಕರೆ ಮಾಡಿ.`
          : `Could not reach backend (${
              err instanceof Error ? err.message : "offline"
            }).\n\nPlease call 112 (Emergency) or 14416 (Tele-MANAS India).`
      );
    }
  }, [setOrbState]);

  const clearStoryCandidate = useCallback(() => setStoryCandidate(null), []);

  return (
    <MiloContext.Provider
      value={{
        senior,
        loadingProfile,
        language,
        orbExpression,
        orbSpeech,
        currentScreen,
        hopTrigger,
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
        refreshProfile,
        selectOrCreateSenior,
        toggleLanguage,
        setOrbState,
        walkToScreen,
        askMiloJoke,
        speakCurrentSpeech,
        sendChatTurn,
        loadChatHistory,
        clearStoryCandidate,
        toggleWakeWord,
        startConversation,
        stopActiveVoice,
        submitOrInterruptVoice,
        handleChatFocus,
        handleChatBlur,
        triggerSOS,
      }}
    >
      {children}
    </MiloContext.Provider>
  );
}

export function useMilo() {
  const ctx = useContext(MiloContext);
  if (!ctx) throw new Error("useMilo must be used inside MiloProvider");
  return ctx;
}
