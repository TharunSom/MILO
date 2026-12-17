import { useEffect, useState } from "react";
import { motion } from "motion/react";
import {
  Activity,
  Bell,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  HeartHandshake,
  Lock,
  Moon,
  PhoneCall,
  Puzzle,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api, type CaregiverDashboardData, type SeniorProfile } from "./lib/api";
import { MiloOrbBadge } from "./components/MiloOrbBadge";

function MiloHeartMark() {
  return (
    <svg width="34" height="34" viewBox="0 0 40 40" fill="none">
      <defs>
        <linearGradient id="whA" x1="4" y1="8" x2="26" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#6EE7B7" />
          <stop offset="55%" stopColor="#2DD4BF" />
          <stop offset="100%" stopColor="#0EA5E9" />
        </linearGradient>
        <linearGradient id="whB" x1="36" y1="8" x2="14" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FDE68A" />
          <stop offset="50%" stopColor="#34D399" />
          <stop offset="100%" stopColor="#0F766E" />
        </linearGradient>
      </defs>
      <path
        d="M20 33C11 26 5 19.5 5 13.5C5 9 8.5 6 12.8 6C16.2 6 18.6 8.2 20 11.4"
        stroke="url(#whA)"
        strokeWidth="3.6"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M20 33C29 26 35 19.5 35 13.5C35 9 31.5 6 27.2 6C23.8 6 21.4 8.2 20 11.4C18.2 15.2 15.5 18.8 11.5 20.5"
        stroke="url(#whB)"
        strokeWidth="3.6"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}

function WellbeingRingWeb({ score, level }: { score: number; level: string }) {
  const r = 34;
  const circ = 2 * Math.PI * r;
  const offset = circ - (Math.max(5, Math.min(100, score)) / 100) * circ;
  return (
    <div className="relative w-20 h-20 flex items-center justify-center shrink-0">
      <svg width="80" height="80">
        <circle cx="40" cy="40" r={r} stroke="rgba(255,255,255,0.12)" strokeWidth="6" fill="none" />
        <circle
          cx="40"
          cy="40"
          r={r}
          stroke="#2DD4BF"
          strokeWidth="6"
          strokeDasharray={`${circ} ${circ}`}
          strokeDashoffset={offset}
          strokeLinecap="round"
          transform="rotate(-90 40 40)"
          fill="none"
        />
      </svg>
      <div className="absolute text-center">
        <div className="text-base font-extrabold leading-none text-white">{Math.round(score)}%</div>
        <div className="text-[11px] font-semibold text-teal-300 mt-0.5">{level}</div>
      </div>
    </div>
  );
}

export default function App() {
  const [seniors, setSeniors] = useState<SeniorProfile[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [dashboard, setDashboard] = useState<CaregiverDashboardData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [backendStatus, setBackendStatus] = useState<Record<string, boolean> | null>(null);

  async function loadSeniors(keepSelected = true) {
    setLoading(true);
    setError(null);
    try {
      const [health, list] = await Promise.all([api.health(), api.listSeniors()]);
      setBackendStatus(health.configured);
      setSeniors(list);
      const nextId =
        keepSelected && selectedId && list.some((s) => s.id === selectedId)
          ? selectedId
          : list[0]?.id || "";
      setSelectedId(nextId);
      if (nextId) {
        const dash = await api.getDashboard(nextId);
        setDashboard(dash);
      } else {
        setDashboard(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to connect to MILO backend.");
    } finally {
      setLoading(false);
    }
  }

  async function selectSenior(id: string) {
    setSelectedId(id);
    setLoading(true);
    setError(null);
    try {
      const dash = await api.getDashboard(id);
      setDashboard(dash);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load caregiver dashboard.");
    } finally {
      setLoading(false);
    }
  }

  async function handleAcknowledge(alertId: string) {
    try {
      await api.acknowledgeAlert(alertId);
      if (selectedId) {
        await selectSenior(selectedId);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not acknowledge alert.");
    }
  }

  useEffect(() => {
    void loadSeniors(false);
  }, []);

  const chartData =
    dashboard?.checkins
      .slice()
      .reverse()
      .map((c) => ({
        date: new Date(c.created_at).toLocaleDateString(undefined, {
          month: "short",
          day: "numeric",
        }),
        moodScore: c.mood_score * 20,
        sleepHours: c.sleep_hours,
        moodLabel: c.mood,
      })) || [];

  const wellbeingLevel = dashboard?.latest_wellbeing?.level;

  return (
    <div
      className="min-h-screen text-[#F8FAFC]"
      style={{
        background:
          "radial-gradient(circle at 20% 0%, #0E2324 0%, #050B0C 48%, #040809 100%)",
      }}
    >
      {/* Frosted Obsidian Navbar */}
      <header className="sticky top-0 z-20 border-b border-white/10 bg-[#050B0C]/85 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <MiloHeartMark />
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-lg font-extrabold tracking-tight">MILO</h1>
                <span className="text-[11px] font-bold uppercase tracking-wider text-teal-300 bg-teal-400/15 border border-teal-400/25 px-2.5 py-0.5 rounded-full">
                  Caregiver Portal
                </span>
              </div>
              <p className="text-xs text-[#7E9691]">
                Consent-verified wellbeing &amp; Memory Lane connection
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {seniors.length > 0 && (
              <select
                value={selectedId}
                onChange={(e) => void selectSenior(e.target.value)}
                className="px-4 py-2 rounded-full border border-white/15 bg-white/5 text-sm font-semibold text-white focus:outline-none focus:ring-2 focus:ring-teal-400"
              >
                {seniors.map((s) => (
                  <option key={s.id} value={s.id} className="bg-[#0B1718] text-white">
                    {s.full_name} · {s.preferred_language.toUpperCase()}
                  </option>
                ))}
              </select>
            )}
            <button
              onClick={() => void loadSeniors(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-white/15 bg-white/5 hover:bg-white/10 text-sm font-semibold transition"
            >
              <RefreshCw className={`w-4 h-4 text-teal-300 ${loading ? "animate-spin" : ""}`} />
              Sync
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-5 sm:px-8 py-7 space-y-7">
        {error && (
          <div className="rounded-2xl border border-rose-400/35 bg-rose-500/15 p-4 flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="font-bold text-rose-200">Backend Connection Needed</p>
              <p className="text-rose-100/80 mt-0.5">{error}</p>
            </div>
          </div>
        )}

        {/* Empty State (Zero Mock Data) */}
        {!loading && !dashboard && !error && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="max-w-xl mx-auto rounded-3xl border border-white/15 bg-white/5 p-10 text-center space-y-5 backdrop-blur-xl"
          >
            <div className="flex justify-center">
              <MiloOrbBadge mood="laugh" size={88} />
            </div>
            <h2 className="text-2xl font-extrabold tracking-tight">
              Awaiting First Senior Profile
            </h2>
            <p className="text-sm text-[#B4C7C3] leading-relaxed">
              MILO runs strictly on real data—no fabricated charts or placeholder profiles.
              Complete onboarding on the <strong>MILO Expo Go</strong> mobile app and your family
              member's consent-gated portal appears right here.
            </p>
            {backendStatus && (
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                {Object.entries(backendStatus).map(([k, ok]) => (
                  <span
                    key={k}
                    className={`px-3 py-1 rounded-full text-xs font-semibold border ${
                      ok
                        ? "bg-teal-400/15 text-teal-300 border-teal-400/30"
                        : "bg-amber-400/15 text-amber-300 border-amber-400/30"
                    }`}
                  >
                    {k}: {ok ? "Connected" : "Needs key in .env"}
                  </span>
                ))}
              </div>
            )}
          </motion.div>
        )}

        {dashboard && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-7"
          >
            {/* Hero Luxury Obsidian + Harmonic Wave Banner */}
            <section
              className="relative rounded-3xl p-6 sm:p-8 border border-white/15 overflow-hidden grid grid-cols-1 lg:grid-cols-12 gap-6 items-center"
              style={{
                background:
                  "radial-gradient(circle at 24% 40%, rgba(251,191,36,0.14), transparent 45%), radial-gradient(circle at 75% 40%, rgba(45,212,191,0.16), transparent 50%), rgba(255,255,255,0.04)",
              }}
            >
              <div className="lg:col-span-7 flex items-center gap-5">
                <MiloOrbBadge
                  mood={wellbeingLevel === "Low" ? "care" : wellbeingLevel === "High" ? "laugh" : "calm"}
                  size={84}
                />
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                      {dashboard.senior.full_name}
                    </h2>
                    {dashboard.senior.city && (
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-white/10 text-[#B4C7C3]">
                        {dashboard.senior.city}
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-[#B4C7C3]">
                    Preferred name <strong className="text-white">{dashboard.senior.preferred_name}</strong> · Language{" "}
                    {dashboard.senior.preferred_language === "kn" ? "Kannada" : "English"}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-1.5 text-xs">
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-teal-400/15 text-teal-300 border border-teal-400/25">
                      <Lock className="w-3 h-3" /> Private Chats Never Shared
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-white/10 text-[#B4C7C3]">
                      Trends: {dashboard.consent.share_wellbeing_trends ? "Consented" : "Paused"}
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-white/10 text-[#B4C7C3]">
                      Memories: {dashboard.consent.share_approved_memories ? "Shared" : "Private"}
                    </span>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 rounded-2xl bg-black/30 border border-white/12 p-5 flex items-center gap-4">
                {dashboard.consent.share_wellbeing_trends && dashboard.latest_wellbeing ? (
                  <>
                    <WellbeingRingWeb
                      score={dashboard.latest_wellbeing.composite_score}
                      level={dashboard.latest_wellbeing.level}
                    />
                    <div className="space-y-1 flex-1 min-w-0">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-teal-300 flex items-center gap-1.5">
                        <Activity className="w-3.5 h-3.5" /> Wellbeing Index
                      </div>
                      <p className="text-xs text-[#E2ECE9] leading-relaxed">
                        {dashboard.latest_wellbeing.explanation}
                      </p>
                      <p className="text-[11px] text-[#7E9691]">
                        {dashboard.latest_wellbeing.disclaimer}
                      </p>
                    </div>
                  </>
                ) : (
                  <p className="text-sm text-[#B4C7C3]">
                    {dashboard.consent.share_wellbeing_trends
                      ? "Waiting for first daily check-in."
                      : "Trend visibility paused by senior privacy settings."}
                  </p>
                )}
              </div>
            </section>

            {/* Asymmetric 8 / 4 Analytics & Supportive Insights */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-8 space-y-6">
                <section className="rounded-3xl border border-white/12 bg-white/[0.045] p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold">Mood &amp; Sleep Continuity</h3>
                      <p className="text-xs text-[#7E9691]">
                        Live check-in logs · Mood scaled 0–100 alongside sleep hours
                      </p>
                    </div>
                    <div className="flex items-center gap-4 text-xs font-semibold text-[#B4C7C3]">
                      <span className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-[#2DD4BF]" /> Mood
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-[#FBBF24]" /> Sleep (hrs)
                      </span>
                    </div>
                  </div>

                  {!dashboard.consent.share_checkin_history ? (
                    <div className="h-64 flex items-center justify-center text-sm text-[#7E9691]">
                      Check-in history sharing is turned off by the senior.
                    </div>
                  ) : chartData.length === 0 ? (
                    <div className="h-64 flex items-center justify-center text-sm text-[#7E9691]">
                      No daily check-ins submitted yet.
                    </div>
                  ) : (
                    <div className="h-64 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={chartData}>
                          <defs>
                            <linearGradient id="miloTealArea" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#2DD4BF" stopOpacity={0.35} />
                              <stop offset="95%" stopColor="#2DD4BF" stopOpacity={0} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                          <XAxis dataKey="date" tick={{ fontSize: 12, fill: "#7E9691" }} />
                          <YAxis tick={{ fontSize: 12, fill: "#7E9691" }} />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: "#0B1718",
                              border: "1px solid rgba(255,255,255,0.16)",
                              borderRadius: 12,
                              color: "#F8FAFC",
                            }}
                          />
                          <Area
                            type="monotone"
                            dataKey="moodScore"
                            name="Mood (0-100)"
                            stroke="#2DD4BF"
                            strokeWidth={2.5}
                            fill="url(#miloTealArea)"
                          />
                          <Area
                            type="monotone"
                            dataKey="sleepHours"
                            name="Sleep (hrs)"
                            stroke="#FBBF24"
                            strokeWidth={2.2}
                            fillOpacity={0}
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </section>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <section className="rounded-3xl border border-white/12 bg-white/[0.045] p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold flex items-center gap-2">
                        <Moon className="w-4 h-4 text-teal-300" /> Recent Check-ins
                      </h3>
                      <span className="text-xs text-[#7E9691]">
                        {dashboard.checkins.length} logged
                      </span>
                    </div>
                    {dashboard.checkins.length === 0 ? (
                      <p className="text-xs text-[#7E9691]">No check-ins yet.</p>
                    ) : (
                      <div className="divide-y divide-white/10">
                        {dashboard.checkins.slice(0, 4).map((c) => (
                          <div key={c.id} className="py-2.5 flex items-center justify-between text-xs">
                            <div>
                              <span className="font-bold text-white">{c.mood}</span>
                              <span className="text-[#B4C7C3]">
                                {" "}
                                · {c.sleep_hours}h ({c.sleep_quality})
                              </span>
                            </div>
                            <span className="text-[#7E9691]">
                              {new Date(c.created_at).toLocaleDateString()}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  <section className="rounded-3xl border border-white/12 bg-white/[0.045] p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold flex items-center gap-2">
                        <Puzzle className="w-4 h-4 text-amber-300" /> Activity &amp; Routine
                      </h3>
                      <span className="text-xs font-semibold text-teal-300">
                        {dashboard.puzzle_stats.completed_count} puzzles
                      </span>
                    </div>
                    <div className="text-xs text-[#B4C7C3]">
                      Best puzzle score:{" "}
                      <strong className="text-white">{dashboard.puzzle_stats.best_score}</strong>
                    </div>
                    {dashboard.active_reminders.length === 0 ? (
                      <p className="text-xs text-[#7E9691]">No active reminders scheduled.</p>
                    ) : (
                      <div className="divide-y divide-white/10">
                        {dashboard.active_reminders.slice(0, 3).map((r) => (
                          <div key={r.id} className="py-2 flex items-center justify-between text-xs">
                            <span className="flex items-center gap-1.5 font-semibold text-white">
                              <Clock className="w-3.5 h-3.5 text-teal-300" /> {r.title}
                            </span>
                            <span className="text-[#7E9691]">{r.scheduled_time}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                </div>
              </div>

              {/* Right 4 cols */}
              <div className="lg:col-span-4 space-y-6">
                {dashboard.consent.share_wellbeing_trends && dashboard.latest_wellbeing && (
                  <section className="rounded-3xl border border-white/12 bg-white/[0.045] p-5 space-y-4">
                    <h3 className="text-sm font-bold">Indicator Drivers</h3>
                    <div className="space-y-3 text-xs">
                      {[
                        ["Mood (45%)", dashboard.latest_wellbeing.mood_component, "bg-[#2DD4BF]"],
                        ["Sleep (35%)", dashboard.latest_wellbeing.sleep_component, "bg-[#FBBF24]"],
                        [
                          "Engagement (20%)",
                          dashboard.latest_wellbeing.engagement_component,
                          "bg-[#34D399]",
                        ],
                      ].map(([label, val, barColor]) => (
                        <div key={String(label)} className="space-y-1">
                          <div className="flex justify-between font-semibold">
                            <span className="text-[#B4C7C3]">{label}</span>
                            <span className="text-white">{val}/100</span>
                          </div>
                          <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${barColor}`}
                              style={{ width: `${val}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="rounded-2xl bg-teal-400/10 border border-teal-400/20 p-3.5 text-xs space-y-1">
                      <div className="font-bold text-teal-300 flex items-center gap-1.5">
                        <HeartHandshake className="w-4 h-4" /> Suggested Supportive Action
                      </div>
                      <p className="text-[#E2ECE9] leading-relaxed">
                        {dashboard.latest_wellbeing.suggested_action}
                      </p>
                    </div>
                  </section>
                )}

                <section className="rounded-3xl border border-white/12 bg-white/[0.045] p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold flex items-center gap-2">
                      <Bell className="w-4 h-4 text-rose-400" /> Safety &amp; Alerts
                    </h3>
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-teal-300 bg-teal-400/15 px-2.5 py-0.5 rounded-full">
                      <PhoneCall className="w-3 h-3" /> 14416
                    </span>
                  </div>

                  {dashboard.alerts.length === 0 ? (
                    <p className="text-xs text-[#7E9691] py-2">
                      No active safety or distress alerts.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {dashboard.alerts.map((alert) => (
                        <div
                          key={alert.id}
                          className="rounded-2xl border border-white/12 bg-black/25 p-3.5 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-xs text-white">{alert.title}</span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                alert.severity === "critical"
                                  ? "bg-rose-500/20 text-rose-300"
                                  : "bg-amber-500/20 text-amber-300"
                              }`}
                            >
                              {alert.severity}
                            </span>
                          </div>
                          <p className="text-xs text-[#B4C7C3]">{alert.explanation}</p>
                          <p className="text-xs font-semibold text-teal-300">
                            {alert.suggested_action}
                          </p>
                          <div className="flex items-center justify-between pt-1">
                            <span className="text-[11px] text-[#7E9691]">
                              {alert.support_resource}
                            </span>
                            {alert.acknowledged ? (
                              <span className="inline-flex items-center gap-1 text-xs font-bold text-teal-300">
                                <CheckCircle2 className="w-3.5 h-3.5" /> Done
                              </span>
                            ) : (
                              <button
                                onClick={() => void handleAcknowledge(alert.id)}
                                className="px-3 py-1 rounded-full bg-teal-400 text-[#050B0C] text-xs font-bold hover:bg-teal-300"
                              >
                                Acknowledge
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            </div>

            {/* Bottom Editorial Memory Lane Shelf */}
            <section className="rounded-3xl border border-white/12 bg-white/[0.045] p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-bold flex items-center gap-2">
                  <BookOpen className="w-5 h-5 text-teal-300" /> Shared Memory Lane Stories
                </h3>
                <span className="text-xs font-semibold text-[#7E9691]">
                  Only stories explicitly marked Shared by {dashboard.senior.preferred_name}
                </span>
              </div>

              {!dashboard.consent.share_approved_memories ? (
                <p className="text-sm text-[#7E9691]">
                  Memory sharing is currently paused by the senior.
                </p>
              ) : dashboard.shared_memories.length === 0 ? (
                <p className="text-sm text-[#7E9691]">
                  No stories shared with family yet.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {dashboard.shared_memories.map((story) => (
                    <article
                      key={story.id}
                      className="rounded-2xl overflow-hidden border border-white/12 bg-black/25 flex flex-col"
                    >
                      <div
                        className="p-4 text-white space-y-1"
                        style={{
                          background: "linear-gradient(135deg, #22172B 0%, #103430 100%)",
                        }}
                      >
                        <span className="text-[11px] font-bold uppercase tracking-wider text-teal-300">
                          {story.era_or_tag}
                        </span>
                        <h4 className="font-bold text-base leading-snug">{story.title}</h4>
                        <div className="flex items-center gap-1 text-[11px] text-[#B4C7C3]">
                          <Calendar className="w-3 h-3" />
                          {new Date(story.created_at).toLocaleDateString()}
                        </div>
                      </div>
                      <p className="p-4 text-xs text-[#B4C7C3] leading-relaxed flex-1">
                        {story.story_text}
                      </p>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </motion.div>
        )}
      </main>
    </div>
  );
}
