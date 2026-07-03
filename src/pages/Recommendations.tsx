import React, { useState, useEffect } from "react";
import { useAuth } from "../context/AuthContext";
import { Link, useNavigate } from "react-router-dom";
import { doc, getDoc, updateDoc, setDoc } from "firebase/firestore";
import { db } from "../firebase";
import { 
  Sparkles, 
  TrendingUp, 
  User, 
  Tag, 
  Calendar as CalendarIcon, 
  MapPin, 
  Plus, 
  Check, 
  X, 
  Cpu, 
  Percent, 
  ArrowRight, 
  CheckCircle, 
  Inbox,
  Lock
} from "lucide-react";
import LoadingSpinner from "../components/LoadingSpinner";

interface Recommendation {
  eventId: string;
  title: string;
  category: string;
  score: number;
  reason: string;
}

interface TrendingEvent {
  eventId: string;
  title: string;
  category: string;
  location: string;
  date: string;
  image: string;
  registrationsCount: number;
  capacity: number;
  score: number;
  reason: string;
}

const CATEGORY_PRESETS = [
  "AI", 
  "Machine Learning", 
  "Cloud Computing", 
  "Cyber Security", 
  "Web Development", 
  "Music", 
  "Art", 
  "Sports",
  "Tech",
  "Design",
  "Business",
  "Health"
];

export default function Recommendations() {
  const { user, token, refetchUser } = useAuth();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<"personalized" | "trending" | "settings">("personalized");
  
  // Data States
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const [trending, setTrending] = useState<TrendingEvent[]>([]);
  const [userInterests, setUserInterests] = useState<string[]>([]);
  const [userCategories, setUserCategories] = useState<string[]>([]);
  
  // Custom Tag Input
  const [newTagInput, setNewTagInput] = useState("");
  
  // UI Loading/Status and Error handlers
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState<Record<string, boolean>>({});
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  // Check if session exists
  useEffect(() => {
    if (!token) {
      navigate("/login", { state: { message: "Please log in to explore personalized AI event suggestions." } });
    }
  }, [token, navigate]);

  // Load preferences from logged in user
  useEffect(() => {
    if (user) {
      setUserInterests(user.interests || []);
      setUserCategories(user.preferredCategories || []);
    }
  }, [user]);

  // Fetch Personalized Recommendations
  const fetchPersonalized = async () => {
    if (!token) return;
    try {
      setLoading(true);
      setErrorMsg("");
      const res = await fetch("/api/recommendations/personalized", {
        headers: {
          "Authorization": `Bearer ${token}`,
          "X-User-Role": user?.role || "attendee"
        }
      });
      if (!res.ok) {
        throw new Error("Failed to consult recommendation engine.");
      }
      const data = await res.json();
      setRecommendations(data);
    } catch (err: any) {
      console.error(err);
      setErrorMsg("Failed to synchronize customized recommendations list from backend.");
    } finally {
      setLoading(false);
    }
  };

  // Fetch Trending Recommendations
  const fetchTrending = async () => {
    try {
      setLoading(true);
      setErrorMsg("");
      const res = await fetch("/api/recommendations/trending");
      if (!res.ok) {
        throw new Error("Unable to obtain trending rankings.");
      }
      const data = await res.json();
      setTrending(data);
    } catch (err: any) {
      console.error(err);
      setErrorMsg("Failed to synchronize active trending event indices.");
    } finally {
      setLoading(false);
    }
  };

  // Initial tab loading dispatcher
  useEffect(() => {
    if (!token) return;
    if (activeTab === "personalized") {
      fetchPersonalized();
    } else if (activeTab === "trending") {
      fetchTrending();
    } else {
      setErrorMsg("");
      setSuccessMsg("");
    }
  }, [activeTab, token]);

  // Handle category preset toggles
  const handleCategoryToggle = (category: string) => {
    setUserCategories(prev => {
      if (prev.includes(category)) {
        return prev.filter(c => c !== category);
      } else {
        return [...prev, category];
      }
    });
  };

  // Custom Interest Tag Add / Remove handlers
  const handleAddInterestTag = () => {
    const trimmed = newTagInput.trim();
    if (!trimmed) return;
    if (userInterests.some(t => t.toLowerCase() === trimmed.toLowerCase())) {
      setNewTagInput("");
      return;
    }
    setUserInterests(prev => [...prev, trimmed]);
    setNewTagInput("");
  };

  const handleRemoveInterestTag = (tagToRemove: string) => {
    setUserInterests(prev => prev.filter(t => t !== tagToRemove));
  };

  // Save Settings to Backend Api
  const handleSavePreferences = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    try {
      setLoading(true);
      setErrorMsg("");
      setSuccessMsg("");

      const res = await fetch("/api/auth/profile", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify({
          interests: userInterests,
          preferredCategories: userCategories
        })
      });

      if (!res.ok) {
        throw new Error("Could not preserve profile settings.");
      }

      const result = await res.json();
      setSuccessMsg("Your interests and preferred categories have been updated successfully!");
      
      // Refetch user profile details globally to sync React views
      await refetchUser();
      
      // Redirect to Personalized tab to let them see AI update live
      setTimeout(() => {
        setActiveTab("personalized");
      }, 1200);

    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || "Failed to preserve settings.");
    } finally {
      setLoading(false);
    }
  };

  // Quick RSVP / Register function for recommending cards
  const handleQuickRegister = async (eventInput: any) => {
    if (!token || !user) return;

    let eventId = "";
    let recObj: any = null;

    if (typeof eventInput === "string") {
      eventId = eventInput;
      // Search inside recommendations or trending maps to match
      recObj = recommendations.find((x: any) => x.eventId === eventId) || trending.find((x: any) => x.eventId === eventId);
    } else if (eventInput && typeof eventInput === "object") {
      recObj = eventInput;
      eventId = eventInput.eventId || eventInput.id;
    }

    if (!eventId) return;

    try {
      setActionLoading(prev => ({ ...prev, [eventId]: true }));
      setErrorMsg("");
      setSuccessMsg("");
      
      // A. Fetch event details from Firestore for synchronization
      const docRef = doc(db, "events", eventId);
      const docSnap = await getDoc(docRef);
      let eventData: any = {};
      if (docSnap.exists()) {
        eventData = docSnap.data();
      }

      const body = {
        title: eventData.title || (recObj ? recObj.title : "AI Recommended Event"),
        description: eventData.description || (recObj ? recObj.description : ""),
        location: eventData.location || (recObj ? recObj.location : "TBD"),
        category: eventData.category || (recObj ? recObj.category : "General"),
        capacity: eventData.maxAttendees || eventData.capacity || (recObj ? recObj.capacity : 100),
        image: eventData.bannerImage || eventData.image || (recObj ? recObj.image : ""),
        ticketPrice: eventData.ticketPrice || (recObj ? recObj.ticketPrice : 0),
        date: eventData.startDate || eventData.date || (recObj ? recObj.date : new Date().toISOString()),
        organizerId: eventData.organizerId || (recObj ? recObj.organizerId : "system")
      };

      // Post to Express RSVP API (Syncs Firestore and creates tickets fallback)
      const res = await fetch(`/api/registrations/${eventId}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`,
          "X-User-Role": user?.role || "attendee"
        },
        body: JSON.stringify(body)
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || "Enrollment transaction failed.");
      }

      // B. Synchronize listing attendees in Firestore Cloud Storage
      if (docSnap.exists()) {
        const currentAttendees = eventData.attendees || [];
        if (!currentAttendees.includes(user.id)) {
          const updated = [...currentAttendees, user.id];
          try {
            await updateDoc(docRef, { attendees: updated });
          } catch (err) {
            console.warn("Firestore sync update was bypassed or skipped:", err);
          }
        }
      } else {
        // Document does not exist in Firestore! We must create it with user as attendee
        const newEventPayload = {
          id: eventId,
          _id: eventId,
          title: body.title,
          description: body.description,
          location: body.location,
          category: body.category,
          eventType: "offline",
          startDate: body.date,
          endDate: body.date,
          maxAttendees: body.capacity,
          ticketPrice: body.ticketPrice,
          bannerImage: body.image,
          organizerId: body.organizerId,
          organizerName: "AI Rec Systems",
          status: "published",
          attendees: [user.id],
          createdAt: new Date().toISOString()
        };
        try {
          await setDoc(docRef, newEventPayload);
          console.log(`Successfully created missing recommended event in Firestore: ${eventId}`);
        } catch (err) {
          console.warn("Firestore setDoc sync failed:", err);
        }
      }

      setSuccessMsg("Success! Seat reserved. Check My Tickets directory.");
      
      // Refresh current records list immediately
      if (activeTab === "personalized") {
        fetchPersonalized();
      } else if (activeTab === "trending") {
        fetchTrending();
      }

    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || "Unable to complete quick registration.");
    } finally {
      setActionLoading(prev => ({ ...prev, [eventId]: false }));
    }
  };

  return (
    <div className="bg-zinc-950 text-zinc-100 min-h-screen py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-10">
        
        {/* Header Hero Branding Panel */}
        <div id="recs-brnd-hero" className="relative p-8 rounded-3xl bg-zinc-900 border border-zinc-800 shadow-2xl overflow-hidden flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6">
          <div className="absolute top-0 right-0 w-80 h-80 bg-gradient-to-br from-indigo-500/10 to-transparent rounded-full blur-3xl pointer-events-none" />
          
          <div className="space-y-2 z-10">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-bold text-indigo-400 bg-indigo-500/10 border border-indigo-500/25 rounded-md uppercase tracking-widest font-mono">
              <Cpu className="w-3.5 h-3.5 animate-spin" />
              <span>Module 6 Recommendation Engine</span>
            </div>
            <h1 className="text-3xl font-extrabold tracking-tight text-white font-mono uppercase bg-clip-text text-transparent bg-gradient-to-r from-zinc-100 to-zinc-400">
              AI Recommendation Base
            </h1>
            <p className="text-sm text-zinc-400 max-w-xl leading-relaxed">
              Explore custom personalized suggestions optimized by Google Gemini, browse rising viral meetups, and personalize your interest radar.
            </p>
          </div>
          
          <div className="z-10 flex-shrink-0">
            <Link
              id="recs-back-dash-btn"
              to="/dashboard"
              className="px-5 py-3 text-xs font-bold text-zinc-300 hover:text-white bg-zinc-950 border border-zinc-800 hover:border-zinc-700 rounded-xl transition-all font-mono uppercase tracking-wider"
            >
              Attendee Dashboard &rarr;
            </Link>
          </div>
        </div>

        {/* Global status alert ribbons */}
        {errorMsg && (
          <div id="recs-err-banner" className="bg-red-500/10 border border-red-500/20 text-red-400 p-4 rounded-xl text-xs font-mono flex items-center gap-3">
            <X className="w-4 h-4 text-red-500 shrink-0" />
            <span className="leading-normal">{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div id="recs-ok-banner" className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 p-4 rounded-xl text-xs font-mono flex items-center gap-3">
            <CheckCircle className="w-4 h-4 text-emerald-505 shrink-0 animate-bounce" />
            <span className="leading-normal">{successMsg}</span>
          </div>
        )}

        {/* Navigation Tabs bar */}
        <div id="recs-tab-menu" className="flex border-b border-zinc-850 gap-2 sm:gap-4 flex-wrap">
          <button
            id="tab-personalized"
            onClick={() => setActiveTab("personalized")}
            className={`pb-4 px-3 text-xs uppercase tracking-widest font-bold font-mono border-b-2 transition-all cursor-pointer flex items-center gap-2 ${
              activeTab === "personalized" 
                ? "border-indigo-500 text-indigo-400" 
                : "border-transparent text-zinc-450 hover:text-zinc-200"
            }`}
          >
            <Sparkles className="w-4 h-4" />
            <span>Personalized For You</span>
          </button>

          <button
            id="tab-trending"
            onClick={() => setActiveTab("trending")}
            className={`pb-4 px-3 text-xs uppercase tracking-widest font-bold font-mono border-b-2 transition-all cursor-pointer flex items-center gap-2 ${
              activeTab === "trending" 
                ? "border-indigo-500 text-indigo-400" 
                : "border-transparent text-zinc-450 hover:text-zinc-200"
            }`}
          >
            <TrendingUp className="w-4 h-4" />
            <span>Trending Events</span>
          </button>

          <button
            id="tab-settings"
            onClick={() => setActiveTab("settings")}
            className={`pb-4 px-3 text-xs uppercase tracking-widest font-bold font-mono border-b-2 transition-all cursor-pointer flex items-center gap-2 ${
              activeTab === "settings" 
                ? "border-indigo-500 text-indigo-400" 
                : "border-transparent text-zinc-450 hover:text-zinc-200"
            }`}
          >
            <User className="w-4 h-4" />
            <span>Interests & Profile Settings</span>
          </button>
        </div>

        {/* Dynamic Inner Panel Viewports */}
        {loading ? (
          <div className="py-24">
            <LoadingSpinner message="Querying matching engine channels..." />
          </div>
        ) : (
          <div className="pt-2">

            {/* A. PERSONALIZED RECOMMENDATIONS VIEW */}
            {activeTab === "personalized" && (
              <div className="space-y-6 animate-fade-in">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-zinc-900 pb-3">
                  <div>
                    <h2 className="text-lg font-bold text-white font-mono uppercase">AI Direct Matches</h2>
                    <p className="text-xs text-zinc-400 mt-0.5">Customized event coordinates selected by Gemini cognitive heuristics.</p>
                  </div>
                  {user && (user.interests?.length === 0 && user.preferredCategories?.length === 0) && (
                    <div className="text-[11px] text-amber-500 bg-amber-500/10 border border-amber-500/25 px-3 py-1.5 rounded-lg max-w-xs font-mono tracking-wider">
                      ⚠️ Profile variables raw. Tap "Interests & Profile Settings" above to feed the AI!
                    </div>
                  )}
                </div>

                {recommendations.length === 0 ? (
                  <div className="py-20 text-center border border-dashed border-zinc-800 rounded-3xl bg-zinc-900/10 space-y-4">
                    <Inbox className="w-10 h-10 text-zinc-600 mx-auto" />
                    <div className="max-w-md mx-auto space-y-2">
                      <h3 className="text-sm font-bold text-zinc-300">No active suggestions available</h3>
                      <p className="text-xs text-zinc-500 leading-relaxed">
                        We couldn't extract any active recommendations. Add custom interests to your profile setting, or browse Trending Events.
                      </p>
                      <button 
                        onClick={() => setActiveTab("settings")}
                        className="mt-3 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs rounded-lg transition-all"
                      >
                        Adjust Interests &rarr;
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {recommendations.map((rec) => (
                      <div 
                        key={rec.eventId} 
                        className="bg-zinc-900 border border-zinc-800 hover:border-zinc-70s rounded-2xl p-6 flex flex-col justify-between transition-all hover:shadow-xl relative overflow-hidden"
                      >
                        {/* Glow indicator corresponding to score rating */}
                        <div className="absolute top-0 left-0 w-1.5 h-full bg-indigo-500" />
                        
                        <div className="space-y-4">
                          <div className="flex items-center justify-between gap-2">
                            <span className="px-2.5 py-0.5 text-[9px] font-bold text-indigo-400 bg-indigo-500/5 border border-indigo-500/20 rounded-md uppercase tracking-wider font-mono">
                              {rec.category}
                            </span>
                            <div className="flex items-center gap-1 font-mono text-[11px]">
                              <span className="font-semibold text-indigo-400">{rec.score}%</span>
                              <span className="text-zinc-500 text-[10px]">match</span>
                            </div>
                          </div>
                          
                          <div className="space-y-1">
                            <h3 className="text-base font-bold text-white tracking-wide">{rec.title}</h3>
                          </div>

                          {/* Matching Reason / Insights Ribbon */}
                          <div className="p-3 bg-zinc-950/80 rounded-xl border border-zinc-850 text-[11.5px] text-zinc-300 leading-relaxed italic">
                            💡 {rec.reason}
                          </div>
                        </div>

                        <div className="pt-6 border-t border-zinc-850/50 mt-6 flex items-center justify-between gap-4">
                          <Link 
                            to={`/event/${rec.eventId}`}
                            className="text-xs font-semibold text-zinc-450 hover:text-zinc-200 transition-all flex items-center gap-1.5"
                          >
                            <span>Explore Details</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </Link>

                          <button
                            id={`quick-reg-${rec.eventId}`}
                            disabled={actionLoading[rec.eventId]}
                            onClick={() => handleQuickRegister(rec.eventId)}
                            className="px-4 py-2 bg-indigo-650 hover:bg-indigo-600 disabled:bg-zinc-800 text-white font-bold text-xs rounded-xl transition-all cursor-pointer uppercase tracking-wider font-mono"
                          >
                            {actionLoading[rec.eventId] ? "Booking..." : "Quick Register"}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* B. TRENDING EVENTS VIEW */}
            {activeTab === "trending" && (
              <div className="space-y-6 animate-fade-in">
                <div>
                  <h2 className="text-lg font-bold text-white font-mono uppercase">Rising Attendance Velocity</h2>
                  <p className="text-xs text-zinc-400 mt-0.5">Most active sessions ordered by ticket enrollment bookings ratio.</p>
                </div>

                {trending.length === 0 ? (
                  <div className="py-20 text-center border border-dashed border-zinc-850 rounded-3xl bg-zinc-900/10 space-y-2">
                    <TrendingUp className="w-8 h-8 text-zinc-650 mx-auto" />
                    <h3 className="text-sm font-bold text-zinc-350">No trending vectors registered</h3>
                    <p className="text-xs text-zinc-550">Publish events and acquire attendance history to populate active streams.</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 gap-6">
                    {trending.map((trend) => (
                      <div 
                        key={trend.eventId}
                        className="bg-zinc-900 border border-zinc-850 rounded-2xl overflow-hidden hover:border-zinc-700 transition-all flex flex-col justify-between"
                      >
                        <div className="p-5 space-y-4">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="px-2 py-0.5 text-[9px] font-bold text-violet-400 bg-violet-500/10 border border-violet-500/10 rounded-md uppercase tracking-wider font-mono">
                              {trend.category}
                            </span>
                            <div className="font-mono text-[10px] text-zinc-500 flex items-center gap-1">
                              <span>Activity Velocity:</span>
                              <span className="text-emerald-450 font-bold">{trend.score} pts</span>
                            </div>
                          </div>

                          <h3 className="text-sm font-bold text-white tracking-wide">{trend.title}</h3>
                          
                          <div className="space-y-1.5 text-[11px] text-zinc-450 font-mono">
                            <div className="flex items-center gap-1.5">
                              <MapPin className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                              <span className="truncate">{trend.location}</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <CalendarIcon className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                              <span>{trend.date ? new Date(trend.date).toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" }) : "Date TBD"}</span>
                            </div>
                          </div>

                          {/* Visual progression bar for booked scale */}
                          <div className="space-y-1 pt-2">
                            <div className="flex justify-between text-[10px] font-mono text-zinc-500">
                              <span>Seats RSVP'd: {trend.registrationsCount} / {trend.capacity}</span>
                              <span>{Math.round((trend.registrationsCount / trend.capacity) * 100)}%</span>
                            </div>
                            <div className="w-full h-1 bg-zinc-950 rounded-full overflow-hidden">
                              <div 
                                className="h-full bg-gradient-to-r from-violet-500 to-indigo-500 rounded-full" 
                                style={{ width: `${Math.min(100, (trend.registrationsCount / trend.capacity) * 100)}%` }}
                              />
                            </div>
                          </div>
                        </div>

                        {/* Banner for hot spot reasoning */}
                        <div className="bg-zinc-950 p-4 border-t border-zinc-850 flex items-center justify-between gap-4 mt-auto">
                          <p className="text-[10.5px] text-indigo-400 leading-relaxed max-w-[65%] italic">
                            🔥 {trend.reason}
                          </p>
                          <div className="flex gap-2">
                            <Link 
                              to={`/event/${trend.eventId}`}
                              className="px-3 py-1.5 bg-zinc-900 hover:bg-zinc-850 text-zinc-300 text-[11px] font-mono font-bold rounded-lg uppercase tracking-wider"
                            >
                              View
                            </Link>
                            <button
                              id={`trend-reg-${trend.eventId}`}
                              disabled={actionLoading[trend.eventId]}
                              onClick={() => handleQuickRegister(trend.eventId)}
                              className="px-3 py-1.5 bg-indigo-650 hover:bg-indigo-600 disabled:bg-zinc-800 text-white text-[11px] font-mono font-bold rounded-lg uppercase tracking-wider cursor-pointer"
                            >
                              Book
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* C. PROFILE INTERESTS & PREFERRED CATEGORIES SETTINGS */}
            {activeTab === "settings" && (
              <form onSubmit={handleSavePreferences} className="space-y-8 animate-fade-in bg-zinc-900 border border-zinc-800 p-6 sm:p-8 rounded-3xl relative overflow-hidden">
                <div className="absolute top-0 right-0 w-64 h-64 bg-indigo-600/5 rounded-full blur-2xl pointer-events-none" />
                
                <div>
                  <h2 className="text-lg font-bold text-white font-mono uppercase">Preferences Settings Center</h2>
                  <p className="text-xs text-zinc-400 mt-0.5">Customize properties immediately scanned by the backend recommendations micro-logic.</p>
                </div>

                {/* 1. SELECT PREFERRED CATEGORIES */}
                <div className="space-y-3">
                  <h3 className="text-xs uppercase tracking-widest font-bold text-zinc-400 font-mono">1. Select Preferred Categories</h3>
                  <p className="text-[11px] text-zinc-450 leading-relaxed">Choose categories describing your optimal domain contexts.</p>
                  
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 pt-1">
                    {CATEGORY_PRESETS.map((catPreset) => {
                      const isSelected = userCategories.includes(catPreset);
                      return (
                        <button
                          id={`preset-cat-${catPreset.replace(/\s+/g, "-")}`}
                          type="button"
                          key={catPreset}
                          onClick={() => handleCategoryToggle(catPreset)}
                          className={`p-3.5 rounded-xl text-left border text-xs font-semibold cursor-pointer transition-all flex items-center justify-between group ${
                            isSelected 
                              ? "bg-indigo-500/10 border-indigo-500 text-indigo-400 font-bold" 
                              : "bg-zinc-950 border-zinc-850 text-zinc-300 hover:border-zinc-700"
                          }`}
                        >
                          <span>{catPreset}</span>
                          <span className={`w-4 h-4 rounded-md flex items-center justify-center shrink-0 border ${
                            isSelected ? "bg-indigo-500 border-indigo-500 text-white" : "border-zinc-700 group-hover:border-zinc-550"
                          }`}>
                            {isSelected && <Check className="w-3 h-3" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 2. CHIP BASED INTEREST ENGINE */}
                <div className="space-y-3 pt-2">
                  <h3 className="text-xs uppercase tracking-widest font-bold text-zinc-400 font-mono">2. Manage Specific Interest Tags</h3>
                  <p className="text-[11px] text-zinc-455 leading-relaxed">Type words or topics representing target session focus themes, then save to construct recommendation scopes.</p>
                  
                  <div className="flex gap-2 max-w-md pt-1">
                    <input
                      id="interest-tag-input"
                      type="text"
                      value={newTagInput}
                      onChange={(e) => setNewTagInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleAddInterestTag();
                        }
                      }}
                      placeholder="Add specific interest (e.g. NextJS, DevOps)"
                      className="bg-zinc-950 border border-zinc-850 rounded-xl px-4 py-3 text-xs text-zinc-250 grow focus:outline-none focus:border-indigo-500"
                    />
                    <button
                      id="interest-tag-add-btn"
                      type="button"
                      onClick={handleAddInterestTag}
                      className="px-4 bg-zinc-950 border border-zinc-800 text-indigo-400 hover:text-indigo-300 rounded-xl font-bold font-mono text-xs flex items-center justify-center cursor-pointer"
                    >
                      <Plus className="w-4.5 h-4.5" />
                    </button>
                  </div>

                  {/* Visual interest chips block */}
                  <div className="flex flex-wrap gap-2 pt-2">
                    {userInterests.length === 0 ? (
                      <span className="text-xs text-zinc-550 leading-loose italic">No tag filters defined. Enter values above.</span>
                    ) : (
                      userInterests.map((tag) => (
                        <div 
                          key={tag} 
                          id={`interest-chip-${tag.replace(/\s+/g, "-")}`}
                          className="px-3 py-1.5 bg-zinc-950 border border-indigo-500/20 text-indigo-300 text-xs font-mono font-medium rounded-lg flex items-center gap-1.5 border-dashed"
                        >
                          <span>{tag}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveInterestTag(tag)}
                            className="text-zinc-500 hover:text-zinc-300 cursor-pointer shrink-0"
                            title="Remove Tag"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Save actions panel */}
                <div className="pt-6 border-t border-zinc-850 flex items-center justify-end gap-3 mt-8">
                  <button 
                    type="button" 
                    onClick={() => {
                      if (user) {
                        setUserInterests(user.interests || []);
                        setUserCategories(user.preferredCategories || []);
                      }
                      setActiveTab("personalized");
                    }} 
                    className="px-5 py-3 text-xs bg-transparent hover:bg-zinc-950/40 text-zinc-400 border border-transparent rounded-xl transition-all"
                  >
                    Reset & Cancel
                  </button>

                  <button
                    id="save-preferences-btn"
                    type="submit"
                    disabled={loading}
                    className="px-6 py-3 bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-800 text-white font-bold text-xs rounded-xl hover:shadow-lg hover:shadow-indigo-600/10 transition-all cursor-pointer uppercase tracking-wider font-mono flex items-center gap-2"
                  >
                    {loading ? "Preserving Preferences..." : "Save Radar Profile"}
                  </button>
                </div>
              </form>
            )}

          </div>
        )}

      </div>
    </div>
  );
}
