import AsyncStorage from "@react-native-async-storage/async-storage";

const DEFAULT_API_URL =
  process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, "") || "http://192.168.1.6:8000";

const API_URL_STORAGE_KEY = "milo_api_url";
const SENIOR_ID_STORAGE_KEY = "milo_senior_id";

export async function getApiBaseUrl(): Promise<string> {
  const custom = await AsyncStorage.getItem(API_URL_STORAGE_KEY);
  return (custom || DEFAULT_API_URL).replace(/\/$/, "");
}

export async function setApiBaseUrl(url: string): Promise<void> {
  await AsyncStorage.setItem(API_URL_STORAGE_KEY, url.trim().replace(/\/$/, ""));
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

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const base = await getApiBaseUrl();
  const res = await fetch(`${base}${path}`, {
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
    ...init,
  });
  if (!res.ok) {
    let msg = `Server error (${res.status})`;
    try {
      const body = await res.json();
      if (body?.detail) msg = String(body.detail);
    } catch {
      const txt = await res.text();
      if (txt) msg = txt;
    }
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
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
    apiFetch<ChatResponse>("/api/companion/chat", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  chatHistory: (seniorId: string) =>
    apiFetch<ConversationTurn[]>(`/api/companion/history/${seniorId}`),

  transcribeAudio: async (uri: string, language?: "en" | "kn") => {
    const base = await getApiBaseUrl();
    const formData = new FormData();
    formData.append("audio", {
      uri,
      name: "voice.m4a",
      type: "audio/m4a",
    } as unknown as Blob);
    if (language) {
      formData.append("language", language);
    }
    const res = await fetch(`${base}/api/companion/voice/stt`, {
      method: "POST",
      body: formData,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err?.detail || `Speech recognition failed (${res.status})`);
    }
    return res.json() as Promise<{ text: string; detected_language: string }>;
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
