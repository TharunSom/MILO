export const API_BASE =
  (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, "") ||
  "http://localhost:8000";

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
  preferred_language: string;
  city: string | null;
  interests: string[];
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  consent: ConsentSettings | null;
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

export interface Checkin {
  id: string;
  mood: string;
  mood_score: number;
  sleep_hours: number;
  sleep_quality: string;
  notes: string | null;
  created_at: string;
}

export interface SafetyAlert {
  id: string;
  severity: string;
  trigger_type: string;
  title: string;
  explanation: string;
  suggested_action: string;
  support_resource: string;
  acknowledged: boolean;
  created_at: string;
}

export interface MemoryStory {
  id: string;
  title: string;
  story_text: string;
  era_or_tag: string;
  created_at: string;
}

export interface ReminderItem {
  id: string;
  category: string;
  title: string;
  scheduled_time: string;
  last_completed_at: string | null;
}

export interface CaregiverDashboardData {
  senior: SeniorProfile;
  consent: ConsentSettings;
  latest_wellbeing: WellbeingSnapshot | null;
  wellbeing_history: WellbeingSnapshot[];
  checkins: Checkin[];
  alerts: SafetyAlert[];
  shared_memories: MemoryStory[];
  puzzle_stats: {
    total_sessions: number;
    completed_count: number;
    best_score: number;
  };
  active_reminders: ReminderItem[];
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  health: () => request<{ status: string; configured: Record<string, boolean> }>("/health"),
  listSeniors: () => request<SeniorProfile[]>("/api/profiles/seniors"),
  getDashboard: (seniorId: string) =>
    request<CaregiverDashboardData>(`/api/caregiver/dashboard/${seniorId}`),
  acknowledgeAlert: (alertId: string) =>
    request<SafetyAlert>(`/api/wellbeing/alerts/${alertId}/acknowledge`, {
      method: "PATCH",
    }),
};
