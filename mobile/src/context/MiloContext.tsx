import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { Alert } from "react-native";
import {
  getSavedSeniorId,
  miloApi,
  setSavedSeniorId,
  type OrbExpression,
  type SeniorProfile,
} from "../lib/api";
import { speakWithElevenLabs } from "../lib/audio";

interface MiloContextValue {
  senior: SeniorProfile | null;
  loadingProfile: boolean;
  language: "en" | "kn";
  orbExpression: OrbExpression;
  orbSpeech: string;
  currentScreen: string;
  hopTrigger: number;
  voiceSpeaking: boolean;
  refreshProfile: () => Promise<void>;
  selectOrCreateSenior: (profile: SeniorProfile) => Promise<void>;
  toggleLanguage: () => Promise<void>;
  setOrbState: (expr: OrbExpression, speech?: string, hop?: boolean) => void;
  walkToScreen: (screen: string) => Promise<void>;
  askMiloJoke: () => Promise<void>;
  speakCurrentSpeech: (overrideText?: string, silentOnMissingKey?: boolean) => Promise<void>;
  triggerSOS: () => Promise<void>;
}

const MiloContext = createContext<MiloContextValue | null>(null);

export function MiloProvider({ children }: { children: React.ReactNode }) {
  const [senior, setSenior] = useState<SeniorProfile | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [language, setLanguage] = useState<"en" | "kn">("en");
  const [orbExpression, setOrbExpression] = useState<OrbExpression>("calm");
  const [orbSpeech, setOrbSpeech] = useState(
    "Hi there! I walk with you on every screen—tap me anytime to talk or share a joke!"
  );
  const [currentScreen, setCurrentScreen] = useState("home");
  const [hopTrigger, setHopTrigger] = useState(0);
  const [voiceSpeaking, setVoiceSpeaking] = useState(false);
  const speechSeqRef = useRef(0);

  const refreshProfile = useCallback(async () => {
    setLoadingProfile(true);
    try {
      const savedId = await getSavedSeniorId();
      if (savedId) {
        try {
          const found = await miloApi.getSenior(savedId);
          setSenior(found);
          setLanguage(found.preferred_language === "kn" ? "kn" : "en");
          return;
        } catch {
          // Saved ID may not exist on a fresh database; check existing profiles
        }
      }
      const list = await miloApi.listSeniors();
      if (list.length > 0) {
        await setSavedSeniorId(list[0].id);
        setSenior(list[0]);
        setLanguage(list[0].preferred_language === "kn" ? "kn" : "en");
      } else {
        setSenior(null);
      }
    } catch {
      // Backend might still be starting or offline; keep null gracefully
    } finally {
      setLoadingProfile(false);
    }
  }, []);

  useEffect(() => {
    void refreshProfile();
  }, [refreshProfile]);

  const selectOrCreateSenior = useCallback(async (profile: SeniorProfile) => {
    await setSavedSeniorId(profile.id);
    setSenior(profile);
    setLanguage(profile.preferred_language === "kn" ? "kn" : "en");
  }, []);

  const setOrbState = useCallback(
    (expr: OrbExpression, speech?: string, hop = false) => {
      setOrbExpression(expr);
      if (speech !== undefined) setOrbSpeech(speech);
      if (hop) setHopTrigger((n) => n + 1);
    },
    []
  );

  const walkToScreen = useCallback(
    async (screen: string) => {
      setCurrentScreen(screen);
      setHopTrigger((n) => n + 1);
      setOrbExpression("hop");

      if (!senior) return;
      try {
        const res = await miloApi.walkthrough(senior.id, screen, language);
        setOrbSpeech(res.guidance);
        setTimeout(() => {
          setOrbExpression(res.orb_expression === "hop" ? "calm" : res.orb_expression);
        }, 700);
      } catch {
        setTimeout(() => setOrbExpression("calm"), 600);
      }
    },
    [language, senior]
  );

  const toggleLanguage = useCallback(async () => {
    const nextLang: "en" | "kn" = language === "en" ? "kn" : "en";
    setLanguage(nextLang);
    if (senior) {
      try {
        const updated = await miloApi.updateSenior(senior.id, {
          preferred_language: nextLang,
        });
        setSenior(updated);
      } catch {
        // Local toggle still updates UI language cleanly
      }
    }
    setOrbState(
      "hop",
      nextLang === "kn"
        ? "ಭಾಷೆಯನ್ನು ಕನ್ನಡಕ್ಕೆ ಬದಲಾಯಿಸಲಾಗಿದೆ! (Kannada preview active)"
        : "Switched to English! How can I brighten your day?",
      true
    );
  }, [language, senior, setOrbState]);

  const speakCurrentSpeech = useCallback(
    async (overrideText?: string, silentOnMissingKey = false) => {
      const target = overrideText || orbSpeech;
      if (!target.trim()) return;
      const seq = ++speechSeqRef.current;
      setVoiceSpeaking(true);
      setOrbExpression((prev) => (prev === "laugh" || prev === "care" ? prev : "listen"));
      try {
        await speakWithElevenLabs(target, language);
      } catch (err) {
        if (seq !== speechSeqRef.current) return;
        const msg = err instanceof Error ? err.message : "Voice playback unavailable.";
        if (!silentOnMissingKey || !msg.includes("ELEVENLABS_API_KEY")) {
          Alert.alert("Voice Playback", msg);
        }
      } finally {
        if (seq === speechSeqRef.current) {
          setVoiceSpeaking(false);
          setOrbExpression("calm");
        }
      }
    },
    [language, orbSpeech]
  );

  const askMiloJoke = useCallback(async () => {
    if (!senior) return;
    setOrbState("think", "Cooking up a fresh robot joke for you...", false);
    try {
      const res = await miloApi.chat({
        senior_id: senior.id,
        message: "Tell me a short, clean, cheerful robot joke!",
        language,
        screen_context: currentScreen,
        request_joke: true,
      });
      setOrbState(res.orb_expression || "laugh", res.reply, true);
      void speakCurrentSpeech(res.reply, true);
    } catch (err) {
      setOrbState(
        "care",
        err instanceof Error ? err.message : "Add GEMINI_API_KEY in backend/.env for live AI jokes."
      );
    }
  }, [currentScreen, language, senior, setOrbState, speakCurrentSpeech]);

  const triggerSOS = useCallback(async () => {
    if (!senior) return;
    try {
      const res = await miloApi.triggerSOS(senior.id);
      setOrbState(
        "care",
        `SOS alert sent to your family! Support: ${res.support_resource}`,
        true
      );
      Alert.alert(
        "Emergency SOS Sent",
        `Caregivers have been alerted.\n\nSupport Resource:\n${res.support_resource}`
      );
    } catch (err) {
      Alert.alert(
        "Emergency Helpline",
        `Could not reach backend (${
          err instanceof Error ? err.message : "offline"
        }).\n\nPlease call 112 (Emergency) or 14416 (Tele-MANAS India).`
      );
    }
  }, [senior, setOrbState]);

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
        refreshProfile,
        selectOrCreateSenior,
        toggleLanguage,
        setOrbState,
        walkToScreen,
        askMiloJoke,
        speakCurrentSpeech,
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
