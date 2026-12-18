import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import * as FileSystem from "expo-file-system/legacy";
import { Alert, Platform } from "react-native";

export function showAppAlert(title: string, message: string): void {
  if (Platform.OS === "web") {
    if (typeof window !== "undefined" && typeof window.alert === "function") {
      window.alert(`${title}\n\n${message}`);
    }
    return;
  }
  Alert.alert(title, message);
}

const API_URL_STORAGE_KEY = "milo_api_url";
const SENIOR_ID_STORAGE_KEY = "milo_senior_id";

function extractHostFromUri(rawUri?: string | null): string | null {
  if (!rawUri) return null;
  const withoutScheme = rawUri.replace(/^[a-zA-Z+.-]+:\/\//, "");
  const hostPort = withoutScheme.split("/")[0] || "";
  const host = hostPort.split(":")[0]?.trim();
  return host || null;
}

export function uint8ToBase64(bytes: Uint8Array): string {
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

function getWebOriginApiUrl(): string | null {
  if (Platform.OS !== "web" || typeof window === "undefined" || !window.location?.origin) {
    return null;
  }
  const { origin, port } = window.location;
  // During local `expo start --web` dev server, route through Metro's `/milo-api` proxy
  if (port === "8081" || port === "19006") {
    return `${origin}/milo-api`;
  }
  // In single-URL FastAPI production hosting (Render / Docker), backend shares the same origin
  return origin.replace(/\/$/, "");
}

/**
 * Automatically resolves the active backend URL:
 * - On Web, connects to the same-origin FastAPI server (or Metro `/milo-api` proxy on dev ports).
 * - In Expo Tunnel mode (`*.exp.direct` / `*.ngrok*`), routes API calls through Metro's
 *   `/milo-api` proxy over HTTPS so 5G/cellular phones connect with a single tunnel.
 * - In LAN mode, routes via Metro's `/milo-api` proxy on the same LAN host:port.
 */
export function getAutoDetectedApiUrl(): string | null {
  const webUrl = getWebOriginApiUrl();
  if (webUrl) {
    return webUrl;
  }

  const hostUri =
    Constants.expoConfig?.hostUri ||
    (Constants.expoGoConfig as { debuggerHost?: string } | null)?.debuggerHost ||
    Constants.linkingUri;
  const host = extractHostFromUri(hostUri);
  if (!host) return null;

  if (/exp\.direct|ngrok/i.test(host)) {
    return `https://${host}/milo-api`;
  }

  if (
    /^(\d{1,3}\.){3}\d{1,3}$/.test(host) &&
    host !== "127.0.0.1" &&
    host !== "0.0.0.0"
  ) {
    const portMatch = hostUri?.match(/:(\d+)/);
    const metroPort = portMatch ? portMatch[1] : "8081";
    return `http://${host}:${metroPort}/milo-api`;
  }
  return null;
}

export function isExpoTunnelHost(): boolean {
  const hostUri =
    Constants.expoConfig?.hostUri ||
    (Constants.expoGoConfig as { debuggerHost?: string } | null)?.debuggerHost ||
    "";
  return /exp\.direct|ngrok/i.test(hostUri);
}

function isPrivateLanHttpUrl(url: string): boolean {
  return /^http:\/\/(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.|127\.0\.0\.1|localhost)/i.test(
    url
  );
}

export function getRecommendedDefaultApiUrl(): string {
  const envUrl = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/$/, "") || "";
  if (envUrl.startsWith("https://")) {
    return envUrl;
  }
  const autoUrl = getAutoDetectedApiUrl();
  if (autoUrl) {
    return autoUrl;
  }
  return envUrl || "http://localhost:8000";
}

export async function getApiBaseUrl(): Promise<string> {
  const custom = (await AsyncStorage.getItem(API_URL_STORAGE_KEY))?.trim().replace(/\/$/, "");
  const autoUrl = getAutoDetectedApiUrl();
  if (custom) {
    // Ignore stale private LAN overrides when running over HTTPS tunnel or browser deployment
    if (autoUrl?.startsWith("https://") && isPrivateLanHttpUrl(custom)) {
      return autoUrl;
    }
    if (Platform.OS === "web" && autoUrl && isPrivateLanHttpUrl(custom)) {
      return autoUrl;
    }
    return custom;
  }
  return getRecommendedDefaultApiUrl();
}

export async function setApiBaseUrl(url: string): Promise<void> {
  const normalized = url.trim().replace(/\/$/, "");
  if (!normalized) {
    await AsyncStorage.removeItem(API_URL_STORAGE_KEY);
    return;
  }
  await AsyncStorage.setItem(API_URL_STORAGE_KEY, normalized);
}

export async function clearApiBaseUrl(): Promise<void> {
  await AsyncStorage.removeItem(API_URL_STORAGE_KEY);
}

export async function testServerHealth(url: string): Promise<boolean> {
  const cleaned = url.trim().replace(/\/$/, "");
  if (!cleaned) return false;
  const res = await fetchWithTimeout(`${cleaned}/health`, { method: "GET" }, cleaned, 6000);
  if (!res.ok) {
    throw new Error(`Health check returned status ${res.status}`);
  }
  return true;
}

export async function getSavedSeniorId(): Promise<string | null> {
  return AsyncStorage.getItem(SENIOR_ID_STORAGE_KEY);
}

export async function setSavedSeniorId(id: string): Promise<void> {
  await AsyncStorage.setItem(SENIOR_ID_STORAGE_KEY, id);
}

export type OrbExpression = "calm" | "laugh" | "listen" | "think" | "care" | "hop";

export interface ConsentSettings {
  share_wellbeing_trends: boolean;
  share_checkin_history: boolean;
  share_safety_alerts: boolean;
  share_approved_memories: boolean;
  share_private_chats: boolean;
}

export interface SeniorProfile {
  id: string;
  full_name: string;
  preferred_name: string;
  age: number | null;
  preferred_language: "en" | "kn";
  response_length: "short" | "balanced" | "warm_detailed";
  city: string | null;
  interests: string[];
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  consent: ConsentSettings | null;
}

export interface ChatResponse {
  reply: string;
  orb_expression: OrbExpression;
  is_joke: boolean;
  safety_triggered: boolean;
  support_resource: string | null;
  memory_saved: string | null;
  story_candidate: {
    title: string;
    story_text: string;
    era_or_tag: string;
  } | null;
  used_memories: string[];
  turn_id: string;
}

export interface VoiceConverseResponse extends ChatResponse {
  transcript: string;
  is_sleep: boolean;
  audio_base64: string | null;
}

export interface ConversationTurn {
  id: string;
  role: "user" | "assistant";
  content: string;
  language: string;
  screen_context: string;
  orb_expression: OrbExpression;
  is_joke: boolean;
  safety_flagged: boolean;
  created_at: string;
}

export interface CheckinRecord {
  id: string;
  mood: string;
  mood_score: number;
  sleep_hours: number;
  sleep_quality: string;
  notes: string | null;
  created_at: string;
}

export interface WellbeingSnapshot {
  id: string;
  level: "Low" | "Medium" | "High";
  composite_score: number;
  mood_component: number;
  sleep_component: number;
  engagement_component: number;
  explanation: string;
  suggested_action: string;
  disclaimer: string;
  created_at: string;
}

export interface MemoryStory {
  id: string;
  senior_id: string;
  title: string;
  story_text: string;
  era_or_tag: string;
  language: string;
  extracted_by_ai: boolean;
  approved_by_senior: boolean;
  shared_with_family: boolean;
  created_at: string;
}

export interface ReminderItem {
  id: string;
  senior_id: string;
  category: "medicine" | "water" | "walk" | "family_call";
  title: string;
  scheduled_time: string;
  is_active: boolean;
  last_completed_at: string | null;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit | undefined,
  base: string,
  timeoutMs = 18000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error(`Request timed out reaching ${base}. Check your backend connection.`);
    }
    throw new Error(
      `Cannot reach MILO backend at ${base}. Ensure uvicorn runs with "--host 0.0.0.0 --port 8000" (allow Windows Firewall port 8000), put phone & laptop on the SAME Wi-Fi, or enter an https:// backend tunnel URL if using 5G.`
    );
  } finally {
    clearTimeout(timer);
  }
}

async function apiFetch<T>(path: string, init?: RequestInit, timeoutMs = 18000): Promise<T> {
  const base = await getApiBaseUrl();
  const res = await fetchWithTimeout(
    `${base}${path}`,
    {
      headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
      ...init,
    },
    base,
    timeoutMs
  );
  const rawText = await res.text();
  if (!res.ok) {
    let msg = `Server error (${res.status})`;
    if (rawText) {
      try {
        const body = JSON.parse(rawText);
        if (body?.detail) {
          msg = String(body.detail);
        } else {
          msg = rawText.slice(0, 180);
        }
      } catch {
        const cleaned = rawText.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
        msg = cleaned ? `${msg}: ${cleaned.slice(0, 140)}` : msg;
      }
    }
    throw new Error(msg);
  }
  return (rawText ? JSON.parse(rawText) : {}) as T;
}

async function readAudioUploadPayload(
  uri: string,
  emptyErrorMessage: string
): Promise<{ audioBase64: string; filename: string }> {
  if (Platform.OS === "web") {
    const res = await fetch(uri);
    const blob = await res.blob();
    const buffer = await blob.arrayBuffer();
    if (buffer.byteLength < 256) {
      throw new Error(emptyErrorMessage);
    }
    const mime = (blob.type || "").toLowerCase();
    let filename = "voice.webm";
    if (mime.includes("mp4") || mime.includes("m4a") || mime.includes("aac")) {
      filename = "voice.m4a";
    } else if (mime.includes("ogg")) {
      filename = "voice.ogg";
    } else if (mime.includes("wav")) {
      filename = "voice.wav";
    }
    return {
      audioBase64: uint8ToBase64(new Uint8Array(buffer)),
      filename,
    };
  }

  const fileUri =
    uri.startsWith("file://") || uri.startsWith("content://") ? uri : `file://${uri}`;
  const info = await FileSystem.getInfoAsync(fileUri);
  if (!info.exists || (typeof info.size === "number" && info.size < 400)) {
    throw new Error(emptyErrorMessage);
  }
  const audioBase64 = await FileSystem.readAsStringAsync(fileUri, {
    encoding: FileSystem.EncodingType.Base64,
  });
  return { audioBase64, filename: "voice.m4a" };
}

export const miloApi = {
  health: () => apiFetch<{ status: string; configured: Record<string, boolean> }>("/health"),

  listSeniors: () => apiFetch<SeniorProfile[]>("/api/profiles/seniors"),

  createSenior: (payload: {
    full_name: string;
    preferred_name: string;
    age?: number;
    preferred_language: "en" | "kn";
    response_length: "short" | "balanced" | "warm_detailed";
    city?: string;
    interests?: string[];
    emergency_contact_name?: string;
    emergency_contact_phone?: string;
  }) =>
    apiFetch<SeniorProfile>("/api/profiles/seniors", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getSenior: (seniorId: string) => apiFetch<SeniorProfile>(`/api/profiles/seniors/${seniorId}`),

  updateSenior: (
    seniorId: string,
    payload: Partial<
      Pick<
        SeniorProfile,
        | "preferred_name"
        | "preferred_language"
        | "response_length"
        | "city"
        | "interests"
        | "emergency_contact_name"
        | "emergency_contact_phone"
      >
    >
  ) =>
    apiFetch<SeniorProfile>(`/api/profiles/seniors/${seniorId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  updateConsent: (seniorId: string, payload: Partial<ConsentSettings>) =>
    apiFetch<ConsentSettings>(`/api/profiles/seniors/${seniorId}/consent`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  addCaregiver: (
    seniorId: string,
    payload: { caregiver_name: string; relationship_label: string; phone?: string }
  ) =>
    apiFetch<{ id: string; caregiver_name: string; access_code: string }>(
      `/api/profiles/seniors/${seniorId}/caregivers`,
      { method: "POST", body: JSON.stringify(payload) }
    ),

  walkthrough: (seniorId: string, screen: string, language?: string) =>
    apiFetch<{ screen: string; guidance: string; orb_expression: OrbExpression }>(
      `/api/companion/walkthrough/${seniorId}?screen=${encodeURIComponent(screen)}${
        language ? `&language=${language}` : ""
      }`
    ),

  chat: (payload: {
    senior_id: string;
    message: string;
    language?: "en" | "kn";
    screen_context?: string;
    request_joke?: boolean;
  }) =>
    apiFetch<ChatResponse>(
      "/api/companion/chat",
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
      35000
    ),

  chatHistory: (seniorId: string) =>
    apiFetch<ConversationTurn[]>(`/api/companion/history/${seniorId}`),

  transcribeAudio: async (uri: string, language?: "en" | "kn") => {
    const { audioBase64, filename } = await readAudioUploadPayload(
      uri,
      "Recorded audio clip was empty."
    );
    return apiFetch<{ text: string; detected_language: string }>(
      "/api/companion/voice/stt-json",
      {
        method: "POST",
        body: JSON.stringify({
          audio_base64: audioBase64,
          filename,
          language: language ?? null,
        }),
      },
      25000
    );
  },

  converseVoice: async (
    uri: string,
    params: {
      senior_id: string;
      language?: "en" | "kn";
      screen_context?: string;
    }
  ) => {
    const { audioBase64, filename } = await readAudioUploadPayload(
      uri,
      "Microphone clip was empty — please speak closer or check mic access."
    );
    return apiFetch<VoiceConverseResponse>(
      "/api/companion/voice/converse-json",
      {
        method: "POST",
        body: JSON.stringify({
          audio_base64: audioBase64,
          filename,
          senior_id: params.senior_id,
          language: params.language ?? null,
          screen_context: params.screen_context || "chat",
        }),
      },
      28000
    );
  },

  submitCheckin: (payload: {
    senior_id: string;
    mood: "Great" | "Good" | "Okay" | "Not well" | "Need support";
    sleep_hours: number;
    sleep_quality: "Restful" | "Fair" | "Restless";
    notes?: string;
  }) =>
    apiFetch<{
      checkin: CheckinRecord;
      wellbeing: WellbeingSnapshot;
      milo_response: string;
      orb_expression: OrbExpression;
      safety_alert_created: boolean;
    }>("/api/wellbeing/checkin", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getCheckins: (seniorId: string) =>
    apiFetch<CheckinRecord[]>(`/api/wellbeing/checkins/${seniorId}`),

  getWellbeingSnapshots: (seniorId: string) =>
    apiFetch<WellbeingSnapshot[]>(`/api/wellbeing/snapshots/${seniorId}`),

  triggerSOS: (seniorId: string, note?: string) =>
    apiFetch<{ id: string; support_resource: string }>("/api/wellbeing/sos", {
      method: "POST",
      body: JSON.stringify({ senior_id: seniorId, note }),
    }),

  listMemories: (seniorId: string) =>
    apiFetch<MemoryStory[]>(`/api/memories/${seniorId}`),

  createMemory: (payload: {
    senior_id: string;
    title: string;
    story_text: string;
    era_or_tag?: string;
    language?: "en" | "kn";
    extracted_by_ai?: boolean;
    shared_with_family?: boolean;
  }) =>
    apiFetch<MemoryStory>("/api/memories", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateMemory: (
    storyId: string,
    payload: Partial<Pick<MemoryStory, "title" | "story_text" | "shared_with_family">>
  ) =>
    apiFetch<MemoryStory>(`/api/memories/${storyId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  deleteMemory: (storyId: string) =>
    apiFetch<{ deleted: boolean }>(`/api/memories/${storyId}`, { method: "DELETE" }),

  listReminders: (seniorId: string) =>
    apiFetch<ReminderItem[]>(`/api/reminders/${seniorId}`),

  createReminder: (payload: {
    senior_id: string;
    category: "medicine" | "water" | "walk" | "family_call";
    title: string;
    scheduled_time: string;
  }) =>
    apiFetch<ReminderItem>("/api/reminders", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  completeReminder: (reminderId: string) =>
    apiFetch<ReminderItem>(`/api/reminders/${reminderId}/complete`, { method: "PATCH" }),

  deleteReminder: (reminderId: string) =>
    apiFetch<{ deleted: boolean }>(`/api/reminders/${reminderId}`, { method: "DELETE" }),

  recordPuzzleSession: (payload: {
    senior_id: string;
    game_type: "memory_match" | "word_game" | "sudoku" | "trivia";
    difficulty?: "gentle" | "classic" | "challenge";
    moves_count: number;
    score: number;
    completed: boolean;
    duration_seconds: number;
  }) =>
    apiFetch("/api/puzzles/sessions", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getPuzzleStats: (seniorId: string) =>
    apiFetch<{
      total_sessions: number;
      completed_count: number;
      best_score: number;
      by_game: Record<string, number>;
    }>(`/api/puzzles/stats/${seniorId}`),
};
