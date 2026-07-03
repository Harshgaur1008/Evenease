import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { 
  ArrowLeft, 
  Sparkles, 
  Calendar, 
  DollarSign, 
  Users, 
  Briefcase, 
  Tag, 
  Hammer, 
  Mic, 
  Clock, 
  AlertTriangle 
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

interface AgendaItem {
  time: string;
  activity: string;
}

interface EstimatedBudget {
  venue: number;
  equipment: number;
  food: number;
  marketing: number;
  staff: number;
  total: number;
}

interface RecommendedResources {
  speakers: string[];
  volunteers: number;
  equipment: string[];
  venueType: string;
}

interface GeneratedEvent {
  title: string;
  description: string;
  category: string;
  eventType: "online" | "offline";
  duration: string;
  agenda: AgendaItem[];
  targetAudience: string;
  recommendedCapacity: number;
  estimatedBudget: EstimatedBudget;
  recommendedResources: RecommendedResources;
  marketingTagline: string;
}

const SAMPLE_PROMPTS = [
  "Beginner-friendly AI Hackathon for university students",
  "Eco-friendly community tree planting & waste reduction meetup",
  "High-end acoustic sunset jazz session with food pairing",
  "Interactive UX design sprint workshop with remote collaboration expert"
];

const LOADING_STEPS = [
  "Awakening Gemini Brainstorming Engine...",
  "Drafting Chronological Schedule Timeline...",
  "Formatting Venue & Staff Expense Planner...",
  "Curating Recommended AV & Speaker Assets...",
  "Polishing Interactive Slogans & Taglines..."
];

export default function AiEventAssistant() {
  const { user, token } = useAuth();
  const navigate = useNavigate();
  const [prompt, setPrompt] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState(0);
  const [errorMsg, setErrorMsg] = useState("");
  const [result, setResult] = useState<GeneratedEvent | null>(null);

  // Set up sequential loader subtitles for great UX
  React.useEffect(() => {
    let interval: NodeJS.Timeout;
    if (loading) {
      setLoadingStep(0);
      interval = setInterval(() => {
        setLoadingStep((prev) => (prev + 1) % LOADING_STEPS.length);
      }, 2200);
    }
    return () => clearInterval(interval);
  }, [loading]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) {
      setErrorMsg("Empty prompt. Please type your event concept description.");
      return;
    }

    try {
      setLoading(true);
      setErrorMsg("");
      setResult(null);

      const response = await fetch("/api/ai/generate-event", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`,
          "X-User-Role": user?.role || "organizer"
        },
        body: JSON.stringify({ prompt: prompt.trim() })
      });

      const contentType = response.headers.get("content-type");
      let data;
      if (contentType && contentType.includes("application/json")) {
        data = await response.json();
      } else {
        const text = await response.text();
        throw new Error(`Server responded with non-JSON format (${response.status} ${response.statusText}). It might be restarting or loading. Please try again. Info: ${text.substring(0, 120)}...`);
      }

      if (!response.ok) {
        throw new Error(data?.message || "Failed to generate plan. Please try again.");
      }

      setResult(data);
    } catch (err: any) {
      console.error("AI Generation failed:", err);
      setErrorMsg(err.message || "An unexpected error occurred. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleCreateEvent = () => {
    if (!result) return;

    // Compile dynamic formatted details inside description safely
    const compiledDescription = `${result.description}

### 🏷️ Marketing Tagline
"${result.marketingTagline}"

### 🎯 Target Audience
${result.targetAudience}

### 📅 Proposed Agenda / Schedule (${result.duration})
${result.agenda.map(item => `- **${item.time}**: ${item.activity}`).join("\n")}

### 💼 Estimated Expense Planner
- Venue Rental: $${result.estimatedBudget.venue}
- Equipment & AV: $${result.estimatedBudget.equipment}
- Food & Beverage: $${result.estimatedBudget.food}
- Marketing & Slogans: $${result.estimatedBudget.marketing}
- Helper Staff Support: $${result.estimatedBudget.staff}
- **Total Projected Budget:** $${result.estimatedBudget.total}

### 🛠️ Recommended Setup & Resources
- Recommended Speakers: ${result.recommendedResources.speakers.join(", ")}
- Suggested Volunteers: ${result.recommendedResources.volunteers} helper(s)
- Required hardware/software: ${result.recommendedResources.equipment.join(", ")}
- Layout structure: ${result.recommendedResources.venueType}`;

    const formattedCategory = ["tech", "environment", "design", "business", "music", "health", "general"].includes(result.category.toLowerCase()) 
      ? result.category.charAt(0).toUpperCase() + result.category.slice(1).toLowerCase() 
      : "Tech";

    // Navigate to create-event form with populated data
    navigate("/create-event", {
      state: {
        aiEventData: {
          title: result.title,
          description: compiledDescription,
          category: formattedCategory,
          eventType: result.eventType === "online" ? "online" : "offline",
          location: result.eventType === "online" ? "Virtual Online Video Link" : `${result.recommendedResources.venueType || "Grand Auditorium TBD"}`,
          capacity: result.recommendedCapacity || 100,
          maxAttendees: result.recommendedCapacity || 100,
          ticketPrice: 0,
          startDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 16),
          endDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000 + 3 * 60 * 60 * 1000).toISOString().slice(0, 16),
        }
      }
    });
  };

  if (!user || user.role !== "organizer") {
    return (
      <div id="unauthorized-assist-page" className="min-h-screen bg-[#050505] text-zinc-100 flex flex-col items-center justify-center p-6">
        <div className="max-w-md w-full text-center space-y-6 bg-zinc-900 border border-zinc-800 p-8 rounded-3xl">
          <div className="w-16 h-16 bg-red-500/10 border border-red-500/25 rounded-2xl flex items-center justify-center mx-auto text-red-400">
            <AlertTriangle className="w-8 h-8" />
          </div>
          <div className="space-y-2">
            <h2 className="text-xl font-bold tracking-tight">Access Restricted</h2>
            <p className="text-sm font-medium text-zinc-400">
              Only authorized Organizer profiles can access the AI Event Assistant.
            </p>
          </div>
          <Link
            id="restricted-assist-redirect"
            to="/"
            className="inline-block px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer"
          >
            Revert to Main Board
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div id="ai-assistant-root-view" className="bg-[#050505] min-h-screen text-zinc-100 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl mx-auto space-y-8">
        
        {/* Navigation line */}
        <div className="flex items-center justify-between">
          <Link
            id="back-to-dashboard-lnk"
            to="/dashboard"
            className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Dashboard</span>
          </Link>
        </div>

        {/* Screen Title Block */}
        <div className="space-y-2 pb-6 border-b border-zinc-850 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-indigo-500/10 border border-indigo-500/25 rounded-xl text-indigo-400">
                <Sparkles className="w-6 h-6 animate-pulse" />
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white leading-none">
                AI Event Assistant
              </h1>
            </div>
            <p className="text-xs sm:text-sm text-zinc-400 max-w-2xl font-medium">
              Leverage Google Gemini AI to brainstorm, schedule, budget, and draft professional events in seconds.
            </p>
          </div>
          
          <div className="flex items-center gap-1.5 bg-indigo-500/10 border border-indigo-505/20 px-3 py-1.5 rounded-full self-start sm:self-center">
            <span className="w-1.5 h-1.5 bg-indigo-400 rounded-full animate-ping"></span>
            <span className="text-[10px] font-bold text-indigo-300 uppercase tracking-wider font-mono">Gemini 3.5 Engine Ready</span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
          
          {/* Prompter Command Card */}
          <div className="lg:col-span-1 space-y-6">
            <div className="bg-zinc-900 border border-zinc-800 p-6 rounded-2xl space-y-5">
              <h2 className="text-sm font-bold uppercase tracking-wider text-indigo-400 flex items-center gap-2">
                <Sparkles className="w-4 h-4" />
                <span>Command Prompt</span>
              </h2>

              <form onSubmit={handleGenerate} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-semibold text-zinc-500 uppercase tracking-widest block">
                    Describe your gathering dream
                  </label>
                  <textarea
                    rows={5}
                    required
                    disabled={loading}
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    placeholder="e.g. A 2-day advanced Rust programming sprint workshop for deep web designers with zero compiler experience..."
                    className="w-full px-4 py-3 bg-zinc-950 border border-zinc-850 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500/50 rounded-xl text-zinc-200 placeholder-zinc-650 text-xs tracking-wide leading-relaxed transition-all outline-hidden resize-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading || !prompt.trim()}
                  className="w-full py-3 bg-indigo-650 hover:bg-indigo-600 disabled:bg-zinc-850 hover:border-indigo-500 text-white font-bold text-xs uppercase tracking-wider rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {loading ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-indigo-200 border-t-transparent rounded-full animate-spin"></div>
                      <span>Brainstorming...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4 animate-pulse" />
                      <span>Generate Event Structure</span>
                    </>
                  )}
                </button>
              </form>

              <div className="border-t border-zinc-850 pt-4 space-y-2.5">
                <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider block">
                  Quick Starter Templates
                </span>
                <div className="flex flex-col gap-1.5">
                  {SAMPLE_PROMPTS.map((sample, idx) => (
                    <button
                      key={idx}
                      type="button"
                      disabled={loading}
                      onClick={() => setPrompt(sample)}
                      className="text-left px-3 py-2 text-[11px] text-zinc-400 hover:text-white bg-zinc-950 hover:bg-zinc-850 border border-zinc-900 hover:border-zinc-800 rounded-lg transition-all truncate outline-hidden cursor-pointer disabled:opacity-50"
                    >
                      "{sample}"
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {errorMsg && (
              <div id="generation-error-toast" className="p-4 bg-red-500/10 border border-red-500/20 text-red-400 rounded-xl text-xs font-medium space-y-1.5">
                <div className="flex items-center gap-2 uppercase tracking-wide font-bold">
                  <AlertTriangle className="w-4 h-4 text-red-400 flex-shrink-0" />
                  <span>Generation Error</span>
                </div>
                <p className="leading-relaxed font-medium">{errorMsg}</p>
              </div>
            )}
          </div>

          {/* Assistant Generator Canvas Stream */}
          <div className="lg:col-span-2">
            <AnimatePresence mode="wait">
              {loading && (
                <motion.div
                  key="loading-frame"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="bg-zinc-90 w-full min-h-[350px] border border-zinc-800 rounded-2xl p-8 flex flex-col items-center justify-center text-center space-y-6"
                >
                  <div className="relative">
                    <div className="w-16 h-16 rounded-full border-4 border-indigo-500/10 border-t-indigo-500 animate-spin"></div>
                    <Sparkles className="w-6 h-6 text-indigo-400 absolute inset-0 m-auto animate-pulse" />
                  </div>
                  
                  <div className="space-y-2.5">
                    <h3 className="text-sm font-bold uppercase tracking-widest text-zinc-200">
                      Generating with Gemini AI
                    </h3>
                    <div className="h-5 overflow-hidden flex justify-center items-center">
                      <motion.p
                        key={loadingStep}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -8 }}
                        className="text-xs text-indigo-400 font-semibold uppercase tracking-wider font-mono"
                      >
                        {LOADING_STEPS[loadingStep]}
                      </motion.p>
                    </div>
                  </div>
                  
                  <div className="max-w-xs text-[10px] text-zinc-500 leading-normal uppercase">
                    Our servers are compiling structured categories, expenses, agendas and taglines. Please do not close or navigate away.
                  </div>
                </motion.div>
              )}

              {!loading && !result && (
                <motion.div
                  key="empty-frame"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="border border-dashed border-zinc-800 rounded-2xl p-12 text-center space-y-4"
                >
                  <div className="w-14 h-14 rounded-full bg-zinc-900 border border-zinc-800 flex items-center justify-center mx-auto text-zinc-500">
                    <Sparkles className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-sm font-bold text-zinc-300">No Draft Rendered</h3>
                    <p className="text-xs text-zinc-500 max-w-sm mx-auto leading-relaxed">
                      Enter an event focus idea inside the command prompt and hit generate to render detailed schedule timelines.
                    </p>
                  </div>
                </motion.div>
              )}

              {!loading && result && (
                <motion.div
                  key="result-frame"
                  initial={{ opacity: 0, scale: 0.98 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="space-y-6"
                >
                  {/* Action Banner to schedule instantly */}
                  <div className="bg-indigo-900/15 border border-indigo-500/25 p-4 sm:p-5 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-4">
                    <div className="space-y-1 text-center sm:text-left">
                      <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center justify-center sm:justify-start gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
                        Plan Generation Completed!
                      </h3>
                      <p className="text-[11px] text-indigo-300">
                        Check details below. Customize or sync automatically to create event drafting right away.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={handleCreateEvent}
                      className="w-full sm:w-auto px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 border border-indigo-700/50 hover:border-indigo-400 text-white font-bold text-xs uppercase tracking-wider rounded-xl cursor-pointer transition-colors shrink-0 shadow-sm"
                    >
                      Create Event From AI Result
                    </button>
                  </div>

                  {/* Dynamic sections */}
                  <div className="bg-zinc-900 border border-zinc-800 p-6 sm:p-8 rounded-2xl space-y-6">
                    
                    {/* Event Title Header & Tagline */}
                    <div className="space-y-3 pb-6 border-b border-zinc-850">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2.5 py-1 bg-zinc-950 border border-zinc-800 rounded-md text-[10px] font-bold text-indigo-450 uppercase tracking-widest leading-none font-mono">
                          {result.category}
                        </span>
                        <span className="px-2.5 py-1 bg-zinc-950 border border-zinc-800 rounded-md text-[10px] font-bold text-zinc-400 uppercase tracking-widest leading-none font-mono">
                          {result.eventType === "online" ? "🌎 Online Streams" : "📍 Offline In-Person"}
                        </span>
                        <span className="px-2.5 py-1 bg-zinc-950 border border-zinc-800 rounded-md text-[10px] font-bold text-zinc-400 uppercase tracking-widest leading-none font-mono">
                          ⏳ {result.duration}
                        </span>
                      </div>

                      <div className="space-y-1">
                        <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
                          {result.title}
                        </h2>
                        {result.marketingTagline && (
                          <p className="text-xs sm:text-sm text-indigo-300 italic font-medium font-sans">
                            "{result.marketingTagline}"
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Left & Right bento outline */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pb-6 border-b border-zinc-850">
                      
                      {/* Description & Target audience */}
                      <div className="space-y-4">
                        <div className="space-y-1.5">
                          <h4 className="text-[10px] font-extrabold uppercase tracking-widest text-zinc-500 flex items-center gap-1.5">
                            <Briefcase className="w-3.5 h-3.5 text-indigo-400" />
                            <span>Overview & Highlights</span>
                          </h4>
                          <p className="text-xs text-zinc-300 leading-relaxed font-normal whitespace-pre-wrap">
                            {result.description}
                          </p>
                        </div>

                        <div className="space-y-1.5">
                          <h4 className="text-[10px] font-extrabold uppercase tracking-widest text-zinc-500 flex items-center gap-1.5">
                            <Users className="w-3.5 h-3.5 text-indigo-400" />
                            <span>Target Audience Profile</span>
                          </h4>
                          <p className="text-xs text-zinc-400 leading-relaxed font-medium">
                            {result.targetAudience}
                          </p>
                        </div>
                      </div>

                      {/* Setup Checklist & Resource suggestions */}
                      <div className="space-y-4 bg-zinc-950/50 border border-zinc-850/50 p-4 rounded-xl">
                        <h4 className="text-[10px] font-extrabold uppercase tracking-widest text-zinc-500 flex items-center gap-1.5 border-b border-zinc-850 pb-2">
                          <Hammer className="w-3.5 h-3.5 text-indigo-400" />
                          <span>AI Resource Recommendations</span>
                        </h4>

                        <div className="space-y-3 text-xs leading-relaxed">
                          <div>
                            <span className="text-[9px] font-bold text-zinc-500 uppercase block">suggested venue structure</span>
                            <span className="text-zinc-300 font-semibold">{result.recommendedResources.venueType}</span>
                          </div>

                          {result.recommendedResources.speakers?.length > 0 && (
                            <div>
                              <span className="text-[9px] font-bold text-zinc-500 uppercase block">highly matches speakers</span>
                              <div className="flex flex-wrap gap-1 mt-1">
                                {result.recommendedResources.speakers.map((speaker, sIdx) => (
                                  <span key={sIdx} className="px-2 py-0.5 bg-zinc-900 border border-zinc-800 text-zinc-350 rounded-md text-[10px] font-medium flex items-center gap-1">
                                    <Mic className="w-2.5 h-2.5 text-indigo-450" />
                                    {speaker}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}

                          <div>
                            <span className="text-[9px] font-bold text-zinc-500 uppercase block">required equipment & AV</span>
                            <p className="text-zinc-400 text-[11px] font-medium leading-relaxed mt-0.5">
                              {result.recommendedResources.equipment.join(", ")}
                            </p>
                          </div>

                          <div className="grid grid-cols-2 gap-4 pt-2 border-t border-zinc-850">
                            <div>
                              <span className="text-[9px] font-bold text-zinc-500 uppercase block">Target Capacity</span>
                              <span className="text-zinc-200 font-extrabold text-sm">{result.recommendedCapacity} Delegates</span>
                            </div>
                            <div>
                              <span className="text-[9px] font-bold text-zinc-500 uppercase block">Volunteers Suggested</span>
                              <span className="text-zinc-200 font-extrabold text-sm">{result.recommendedResources.volunteers} Headcount</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Timeline Schedule details */}
                    <div className="space-y-4">
                      <h4 className="text-[10px] font-extrabold uppercase tracking-widest text-zinc-500 flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-indigo-400" />
                        <span>AI Agenda Generator Timeline</span>
                      </h4>

                      <div className="border border-zinc-850 rounded-xl overflow-hidden bg-zinc-950 font-mono text-[11px]">
                        <div className="grid grid-cols-3 bg-zinc-900 border-b border-zinc-850 text-zinc-500 font-bold uppercase tracking-wider py-2.5 px-4">
                          <span className="col-span-1">Interval Block</span>
                          <span className="col-span-2">Action Activity Focus</span>
                        </div>
                        <div className="divide-y divide-zinc-850">
                          {result.agenda.map((item, aIdx) => (
                            <div key={aIdx} className="grid grid-cols-3 py-3 px-4 hover:bg-zinc-900/40 transition-colors">
                              <span className="col-span-1 font-bold text-indigo-400">{item.time}</span>
                              <span className="col-span-2 text-zinc-300 font-sans">{item.activity}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Budget breakdown planner */}
                    <div className="pt-6 border-t border-zinc-850 space-y-4">
                      <h4 className="text-[10px] font-extrabold uppercase tracking-widest text-zinc-500 flex items-center gap-1.5">
                        <DollarSign className="w-3.5 h-3.5 text-indigo-400" />
                        <span>AI Budget Planner Spreadsheet</span>
                      </h4>

                      <div className="grid grid-cols-1 sm:grid-cols-3 xl:grid-cols-6 gap-3.5">
                        <div className="p-3 bg-zinc-950 border border-zinc-850 rounded-xl text-center space-y-1">
                          <span className="text-[9px] font-bold text-zinc-500 uppercase tracking-wider block">venue rental</span>
                          <span className="text-zinc-250 font-bold font-mono">${result.estimatedBudget.venue}</span>
                        </div>
                        <div className="p-3 bg-zinc-950 border border-zinc-850 rounded-xl text-center space-y-1">
                          <span className="text-[9px] font-bold text-zinc-500 uppercase tracking-wider block">AV & Equipment</span>
                          <span className="text-zinc-250 font-bold font-mono">${result.estimatedBudget.equipment}</span>
                        </div>
                        <div className="p-3 bg-zinc-950 border border-zinc-850 rounded-xl text-center space-y-1">
                          <span className="text-[9px] font-bold text-zinc-500 uppercase tracking-wider block">Catering Food</span>
                          <span className="text-zinc-250 font-bold font-mono">${result.estimatedBudget.food}</span>
                        </div>
                        <div className="p-3 bg-zinc-950 border border-zinc-850 rounded-xl text-center space-y-1">
                          <span className="text-[9px] font-bold text-zinc-500 uppercase tracking-wider block">Marketing Adverts</span>
                          <span className="text-zinc-250 font-bold font-mono">${result.estimatedBudget.marketing}</span>
                        </div>
                        <div className="p-3 bg-zinc-950 border border-zinc-850 rounded-xl text-center space-y-1">
                          <span className="text-[9px] font-bold text-zinc-500 uppercase tracking-wider block">Staff Wages</span>
                          <span className="text-zinc-250 font-bold font-mono">${result.estimatedBudget.staff}</span>
                        </div>
                        <div className="p-3 bg-indigo-950/30 border border-indigo-500/25 rounded-xl text-center space-y-1">
                          <span className="text-[9px] font-bold text-indigo-400 uppercase tracking-wider block">total projected</span>
                          <span className="text-indigo-305 font-extrabold font-mono text-sm">${result.estimatedBudget.total}</span>
                        </div>
                      </div>
                    </div>

                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

        </div>

      </div>
    </div>
  );
}
