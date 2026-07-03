import React, { useState, useEffect } from "react";
import { useAuth } from "../context/AuthContext";
import { Link } from "react-router-dom";
import {
  PlusCircle,
  Calendar as CalendarIcon,
  MapPin,
  Trash2,
  XCircle,
  Users,
  AlertCircle,
  Sparkles,
  ArrowRight,
  ShieldAlert,
  SlidersHorizontal,
  ChevronRight,
  BookmarkCheck,
  LayoutGrid
} from "lucide-react";
import { Event } from "../types";
import { collection, getDocs, doc, deleteDoc, query, where, getDoc, updateDoc, setDoc } from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "../firebase";
import LoadingSpinner from "../components/LoadingSpinner";
import SearchBar from "../components/SearchBar";

export default function Dashboard() {
  const { user, token, dbStatus } = useAuth();

  // Feeds
  const [eventsList, setEventsList] = useState<Event[]>([]);
  const [recommended, setRecommended] = useState<any[]>([]);
  const [recentReflections, setRecentReflections] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [successMsg, setSuccessMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  // Filters State for dashboard items
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");

  const loadDashboardFeeds = async () => {
    if (!user) return;
    try {
      setLoading(true);
      setErrorMsg("");

      // 1. Fetch user-contextual list
      let userQuery;
      if (user.role === "organizer") {
        userQuery = query(collection(db, "events"), where("organizerId", "==", user.id));
      } else {
        userQuery = query(collection(db, "events"), where("attendees", "array-contains", user.id));
      }

      const qResult = await getDocs(userQuery);
      const loaded: Event[] = [];
      qResult.forEach((docSnap) => {
        const d = docSnap.data() as any;
        loaded.push({
          id: docSnap.id,
          _id: docSnap.id,
          title: d.title || "",
          description: d.description || "",
          category: d.category || "General",
          location: d.location || "",
          eventType: d.eventType || "offline",
          startDate: d.startDate || d.date || "",
          endDate: d.endDate || d.date || "",
          maxAttendees: d.maxAttendees || d.capacity || 100,
          ticketPrice: d.ticketPrice || 0,
          bannerImage: d.bannerImage || d.image || "",
          organizerId: d.organizerId || "",
          organizerName: d.organizerName || "",
          status: d.status || "published",
          attendees: d.attendees || [],
          createdAt: d.createdAt || ""
        });
      });

      // Sort with newest on top
      loaded.sort((a, b) => {
        const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return dateB - dateA;
      });
      setEventsList(loaded);

      // 2. Fetch Personalized Recommendations for attendees from recommendations API
      if (user.role === "attendee" && token) {
        try {
          const recoRes = await fetch("/api/recommendations/personalized", {
            headers: {
              "Authorization": `Bearer ${token}`,
              "X-User-Role": user.role
            }
          });
          if (recoRes.ok) {
            const recoData = await recoRes.json();
            setRecommended(recoData.slice(0, 3));
          }
        } catch (rErr) {
          console.error("Failed to load personalized recommendations on dashboard:", rErr);
        }
      }

      // 3. Fetch Recent Reflection Reports for organizers
      if (user.role === "organizer" && token) {
        try {
          const refRes = await fetch("/api/ai/recent-reflections", {
            headers: {
              "Authorization": `Bearer ${token}`,
              "X-User-Role": user.role
            }
          });
          if (refRes.ok) {
            const refData = await refRes.json();
            if (refData.success) {
              setRecentReflections(refData.reflections || []);
            }
          }
        } catch (rErr) {
          console.error("Failed to load recent reflections on dashboard:", rErr);
        }
      }

    } catch (err: any) {
      console.error("Dashboard list fetch error:", err);
      setErrorMsg("Failed to synchronize metric arrays or lists.");
    } finally {
      setLoading(false);
    }
  };

  const handleQuickRegister = async (eventInput: any) => {
    if (!token || !user) return;
    try {
      setLoading(true);
      setErrorMsg("");
      setSuccessMsg("");

      let eventId = "";
      let recObj: any = null;

      if (typeof eventInput === "string") {
        eventId = eventInput;
        // Search inside recommended state for item matching ID
        recObj = recommended.find((x: any) => x.eventId === eventId);
      } else if (eventInput && typeof eventInput === "object") {
        recObj = eventInput;
        eventId = eventInput.eventId || eventInput.id;
      }

      if (!eventId) return;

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
        throw new Error(data.message || "Enrollment failed.");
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

      setSuccessMsg("Success! Seat registered. View ticket details in My Tickets.");
      await loadDashboardFeeds();
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || "Could not register seat.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      loadDashboardFeeds();
    }
  }, [user]);

  // Remove Event Organizer hook
  const handleRemoveEvent = async (id: string) => {
    if (!window.confirm("Are you sure you want to cancel and remove this session schedule from the directory?")) return;
    try {
      setLoading(true);
      const ref = doc(db, "events", id);
      try {
        await deleteDoc(ref);
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `events/${id}`);
      }
      setSuccessMsg("Event listing successfully removed from Cloud database.");
      setEventsList(prev => prev.filter(e => e.id !== id));
    } catch (err: any) {
      setErrorMsg(err.message || "Failed removing listed items.");
    } finally {
      setLoading(false);
    }
  };

  // Rescind / Cancel Seat RSVP
  const handleCancelReservation = async (id: string) => {
    if (!user) return;
    if (!window.confirm("Are you sure you want to cancel your seat registration for this gathering?")) return;
    try {
      setLoading(true);
      const ref = doc(db, "events", id);
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        throw new Error("Event profile records not found.");
      }
      const attendees: string[] = snap.data().attendees || [];
      const updated = attendees.filter(uid => uid !== user.id);
      
      try {
        await updateDoc(ref, { attendees: updated });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `events/${id}`);
      }

      setSuccessMsg("Seat reservation withdrawn successfully.");
      setEventsList(prev => prev.filter(e => e.id !== id));
    } catch (err: any) {
      setErrorMsg(err.message || "Could not withdraw RSVP.");
    } finally {
      setLoading(false);
    }
  };

  // Perform filtering on dashboard tables
  const filteredDashboardEvents = () => {
    let list = [...eventsList];
    if (selectedCategory && selectedCategory !== "all") {
      list = list.filter(e => e.category.toLowerCase() === selectedCategory.toLowerCase());
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(e => e.title.toLowerCase().includes(q) || e.location.toLowerCase().includes(q));
    }
    return list;
  };

  const dashboardList = filteredDashboardEvents();

  // Metrics for Organizers
  const totalHosted = eventsList.length;
  const publishedHosted = eventsList.filter(e => e.status === "published").length;
  const draftHosted = eventsList.filter(e => e.status === "draft").length;

  if (!user) {
    return (
      <div id="unauthorized-dashboard" className="min-h-screen bg-[#050505] flex items-center justify-center p-6 text-zinc-100">
        <div className="max-w-md w-full bg-zinc-900 border border-zinc-805 p-8 rounded-3xl text-center space-y-6">
          <ShieldAlert className="w-12 h-12 text-rose-400 mx-auto" />
          <h2 className="text-xl font-bold">Session State Inaccessible</h2>
          <p className="text-xs text-zinc-400">Authenticate through login credentials to view your workspace.</p>
          <Link to="/login" className="inline-block px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 rounded-xl text-xs font-bold transition-all">
            Proceed to Login
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div id="dashboard-view" className="bg-[#050505] min-h-screen text-zinc-100 pb-20 font-sans">
      
      {/* Dynamic Header Frame */}
      <div className="relative border-b border-zinc-850 py-12 overflow-hidden bg-radial from-indigo-950/20 via-[#050505] to-[#050505]">
        <div className="absolute top-1/3 right-1/4 w-[280px] h-[280px] bg-indigo-505/5 rounded-full blur-[90px] pointer-events-none"></div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
            <div>
              <span className="px-2.5 py-1 text-[10px] font-bold text-indigo-400 bg-indigo-500/10 border border-indigo-505/20 rounded-lg uppercase tracking-wider block w-fit">
                {user.role} workspace
              </span>
              <h1 className="text-2xl sm:text-3.5xl font-extrabold mt-3 tracking-tight text-white leading-none">
                Salutations, <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-305 to-zinc-200">{user.name}</span>
              </h1>
              <p className="text-xs text-zinc-450 font-medium mt-1.5">
                Oversee your customized configurations, schedules, and profile limits.
              </p>
            </div>

            {/* Quick dashboard badges depending on active roles */}
            {user.role === "organizer" ? (
              <div className="grid grid-cols-3 gap-3.5 max-w-md w-full md:w-auto">
                <div className="bg-zinc-900/60 border border-zinc-800 p-4 rounded-xl text-center">
                  <span className="text-[10px] font-mono font-bold text-zinc-500 uppercase tracking-widest block">Total</span>
                  <p className="text-lg font-extrabold text-white mt-1">{totalHosted}</p>
                </div>
                <div className="bg-zinc-900/60 border border-zinc-850 p-4 rounded-xl text-center">
                  <span className="text-[10px] font-mono font-bold text-zinc-500 uppercase tracking-widest block">Published</span>
                  <p className="text-lg font-extrabold text-emerald-400 mt-1">{publishedHosted}</p>
                </div>
                <div className="bg-zinc-900/60 border border-zinc-850 p-4 rounded-xl text-center">
                  <span className="text-[10px] font-mono font-bold text-zinc-505 uppercase tracking-widest block">Drafts</span>
                  <p className="text-lg font-extrabold text-amber-400 mt-1">{draftHosted}</p>
                </div>
              </div>
            ) : (
              <div className="flex gap-4">
                <div className="bg-zinc-900/40 border border-zinc-800 px-5 py-3.5 text-center min-w-[110px] rounded-xl flex flex-col justify-center">
                  <span className="text-[10px] font-mono font-bold text-zinc-500 uppercase tracking-wider">Booked Gathers</span>
                  <p className="text-xl font-extrabold text-white mt-1">{eventsList.length}</p>
                </div>
                <div className="bg-zinc-900/40 border border-zinc-800 px-5 py-3.5 text-center min-w-[110px] rounded-xl flex flex-col justify-center">
                  <div className="text-[10px] font-mono font-bold text-zinc-500 uppercase tracking-wider mb-1">Database</div>
                  <span className="text-[9px] font-extrabold bg-indigo-505/10 text-indigo-400 border border-indigo-500/20 px-2.5 py-0.5 rounded-md uppercase">
                    Firestore Sync
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-10">
        
        {/* Messages */}
        {(successMsg || errorMsg) && (
          <div className="mb-8 space-y-3">
            {successMsg && (
              <div id="dash-success-alert" className="p-4 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded-2xl flex items-center justify-between text-sm">
                <span className="font-semibold flex items-center gap-2"><Sparkles className="w-5 h-5 text-emerald-400" /> {successMsg}</span>
                <button onClick={() => setSuccessMsg("")} className="text-[11px] font-mono uppercase font-bold text-zinc-500 hover:text-white cursor-pointer">dismiss</button>
              </div>
            )}
            {errorMsg && (
              <div id="dash-error-alert" className="p-4 bg-red-500/10 border border-red-500/20 text-red-400 rounded-2xl flex items-center justify-between text-sm">
                <span className="font-semibold flex items-center gap-2"><AlertCircle className="w-5 h-5 text-red-500" /> {errorMsg}</span>
                <button onClick={() => setErrorMsg("")} className="text-[11px] font-mono uppercase font-bold text-zinc-500 hover:text-white cursor-pointer">dismiss</button>
              </div>
            )}
          </div>
        )}

        {/* Organizer Panel Grid splitting */}
        {user.role === "organizer" ? (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            
            {/* Quick launch controls block left */}
            <div className="lg:col-span-1 space-y-6">
              <div className="bg-zinc-900 border border-zinc-805 p-6 rounded-3xl shadow-xl space-y-5">
                <h3 className="text-base font-bold text-zinc-200 tracking-wide uppercase border-b border-zinc-850 pb-3">
                  Launcher controls
                </h3>

                <p className="text-xs text-zinc-450 leading-relaxed font-medium">
                  Plan, host, and oversee multiple coordinates easily through custom profiles.
                </p>

                <div className="space-y-3">
                  <Link
                    id="dash-ai-assistant-btn"
                    to="/ai-event-assistant"
                    className="w-full py-3 bg-zinc-950 hover:bg-zinc-900 border border-indigo-500/25 hover:border-indigo-500/50 hover:shadow-lg hover:shadow-indigo-500/5 text-indigo-400 hover:text-indigo-300 font-bold text-xs rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer uppercase tracking-wider font-mono"
                  >
                    <Sparkles className="w-4 h-4 animate-pulse" />
                    <span>AI Event Assistant</span>
                  </Link>

                  <Link
                    id="dash-quick-create-btn"
                    to="/create-event"
                    className="w-full py-3 bg-indigo-600 hover:bg-indigo-500 hover:shadow-lg hover:shadow-indigo-600/10 text-white font-bold text-xs rounded-2xl transition-all flex items-center justify-center gap-2 cursor-pointer uppercase tracking-wider"
                  >
                    <PlusCircle className="w-4.5 h-4.5" />
                    <span>Quick Create Event</span>
                  </Link>

                  <Link
                    id="dash-organizer-analytics-btn"
                    to="/dashboard/analytics"
                    className="w-full py-3 bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 hover:shadow-lg hover:shadow-indigo-600/15 text-white font-bold text-xs rounded-2xl transition-all flex items-center justify-center gap-2 cursor-pointer uppercase tracking-wider"
                  >
                    <SlidersHorizontal className="w-4 h-4" />
                    <span>Analytics & Insights</span>
                  </Link>

                  <Link
                    id="dash-manage-listings-btn"
                    to="/my-events"
                    className="w-full py-3 bg-zinc-800 hover:bg-zinc-750/80 text-zinc-200 border border-zinc-700/50 font-bold text-xs rounded-2xl transition-all flex items-center justify-center gap-2 cursor-pointer uppercase tracking-wider"
                  >
                    <LayoutGrid className="w-4 h-4" />
                    <span>Configure My Listings</span>
                  </Link>
                </div>
              </div>

              {/* Minimal category search filters */}
              <div className="bg-zinc-900/60 border border-zinc-850 p-5 rounded-2xl space-y-4">
                <h4 className="text-xs font-bold text-zinc-400 tracking-widest uppercase">Quick List filter</h4>
                <div className="space-y-1.5 text-zinc-450 text-xs">
                  {["all", "Tech", "Environment", "Design", "Business", "Music", "Health"].map(cat => (
                    <button
                      id={`dash-filter-cat-${cat}`}
                      key={cat}
                      onClick={() => setSelectedCategory(cat)}
                      className={`w-full text-left py-2 px-3 rounded-lg flex items-center justify-between font-semibold transition-all cursor-pointer ${
                        selectedCategory === cat ? "bg-indigo-600/10 text-indigo-400 font-bold" : "hover:text-zinc-200 hover:bg-zinc-900/60"
                      }`}
                    >
                      <span className="capitalize">{cat === "all" ? "All Categories" : cat}</span>
                      <ChevronRight className="w-3 h-3" />
                    </button>
                  ))}
                </div>
              </div>

              {/* Reflection Quick Actions */}
              <div className="bg-zinc-900/60 border border-zinc-850 p-5 rounded-2xl space-y-4">
                <h4 className="text-xs font-bold text-zinc-400 tracking-widest uppercase flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-indigo-400" /> Reflection Actions
                </h4>
                <div className="space-y-2.5 text-zinc-400 text-xs">
                  <p className="text-[10.5px] leading-relaxed text-zinc-500">
                    Once events conclude, you can compile AI-powered post-event analyses, generate PDF summaries, and benchmark event performance.
                  </p>
                  <div className="pt-1.5 space-y-2">
                    <div className="p-3 bg-zinc-950/40 border border-zinc-850 rounded-xl flex items-center justify-between text-[11px]">
                      <span>Compare Event Profiles</span>
                      <span className="text-[10px] font-bold text-indigo-400 bg-indigo-500/10 border border-indigo-500/20 px-1.5 py-0.5 rounded">Active</span>
                    </div>
                    <div className="p-3 bg-zinc-950/40 border border-zinc-850 rounded-xl flex items-center justify-between text-[11px]">
                      <span>Export PDF summaries</span>
                      <span className="text-[10px] font-bold text-indigo-400 bg-indigo-500/10 border border-indigo-500/20 px-1.5 py-0.5 rounded">Active</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Recent Reflection Reports */}
              <div className="bg-zinc-900/60 border border-zinc-850 p-5 rounded-2xl space-y-4" id="recent-reflections-widget">
                <h4 className="text-xs font-bold text-zinc-400 tracking-widest uppercase">Recent Reflections</h4>
                {recentReflections.length === 0 ? (
                  <div className="p-4 text-center bg-zinc-950/30 border border-zinc-850 border-dashed rounded-xl text-zinc-600 text-xs">
                    No post-event reflections compiled yet.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
                    {recentReflections.slice(0, 4).map((ref, idx) => (
                      <Link
                        key={idx}
                        to={`/dashboard/reflection/${ref.eventId}`}
                        className="block p-3 bg-zinc-950/60 hover:bg-zinc-950 hover:border-zinc-700 border border-zinc-850 rounded-xl transition-all"
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="font-bold text-zinc-200 text-xs truncate max-w-[140px]">{ref.eventTitle}</span>
                          <span className="text-[9px] text-indigo-400 bg-indigo-500/10 border border-indigo-500/20 px-1.5 py-0.25 rounded font-mono font-bold">
                            Score: {ref.report?.successScore}
                          </span>
                        </div>
                        <span className="text-[9px] text-zinc-600 font-mono">
                          Compiled {new Date(ref.createdAt).toLocaleDateString()}
                        </span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* List block right */}
            <div className="lg:col-span-2 space-y-6">
              <div className="bg-zinc-900 border border-zinc-800 p-6 sm:p-8 rounded-3xl shadow-xl space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div>
                    <h3 className="text-base font-bold text-white tracking-wide uppercase">Your Hosted Experiences</h3>
                    <p className="text-xs text-zinc-450 font-normal mt-0.5">Below are files cataloged under your current active organizer UID.</p>
                  </div>
                </div>

                <div className="pt-2">
                  <SearchBar value={searchQuery} onChange={setSearchQuery} placeholder="Filter listed items by title..." />
                </div>

                {loading ? (
                  <LoadingSpinner message="Consulting workspace logs..." />
                ) : dashboardList.length === 0 ? (
                  <div className="py-16 text-center border-2 border-dashed border-zinc-800 rounded-3xl space-y-4 bg-zinc-950/20">
                    <CalendarIcon className="w-10 h-10 text-zinc-650 mx-auto" />
                    <div className="space-y-1 mx-auto max-w-sm">
                      <h4 className="text-sm font-bold text-zinc-300">No events found</h4>
                      <p className="text-xs text-zinc-455 font-medium leading-relaxed">Adjust filters above or click the Quick Create Event control to schedule new gatherings.</p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {dashboardList.map(evt => {
                      const eid = evt.id || evt._id || "";
                      return (
                        <div key={eid} className="p-4 bg-zinc-950/40 border border-zinc-855 rounded-2xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 hover:border-zinc-700 transition-all">
                          <div className="flex items-start gap-4">
                            <div className="w-10 h-10 rounded-xl bg-indigo-505/10 border border-indigo-500/10 text-indigo-400 flex items-center justify-center font-bold flex-shrink-0">
                              <CalendarIcon className="w-5 h-5" />
                            </div>
                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="px-2 py-0.5 text-[9px] font-bold text-indigo-400 bg-indigo-500/10 border border-indigo-500/20 rounded-md uppercase tracking-wider">
                                  {evt.category}
                                </span>
                                <span className={`px-2 py-0.5 text-[9px] font-bold uppercase rounded-md border ${evt.status === "draft" ? "bg-amber-500/10 text-amber-400 border-amber-500/20" : "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"}`}>
                                  {evt.status}
                                </span>
                              </div>
                              <h4 className="text-sm font-bold text-zinc-100 mt-1">{evt.title}</h4>
                              <p className="text-[11px] text-zinc-500 mt-1 block font-mono">
                                Registered Seats: {evt.attendees?.length || 0} / {evt.maxAttendees || 100}
                              </p>
                            </div>
                          </div>
                          
                          <div className="flex items-center gap-2 pl-14 sm:pl-0">
                            <Link
                              to={`/event/${eid}`}
                              className="px-3 py-1.5 bg-zinc-900 border border-zinc-800 hover:border-zinc-700 text-zinc-300 text-xs font-semibold rounded-lg text-center"
                            >
                              Explore
                            </Link>
                            <Link
                              to={`/dashboard/reflection/${eid}`}
                              className="px-3 py-1.5 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/20 text-emerald-400 text-xs font-semibold rounded-lg text-center"
                              id={`btn-reflection-${eid}`}
                            >
                              Reflection
                            </Link>
                            <Link
                              to={`/dashboard/event-performance/${eid}`}
                              className="px-3 py-1.5 bg-violet-500/10 hover:bg-violet-500/20 border border-violet-500/20 text-violet-400 text-xs font-semibold rounded-lg text-center"
                            >
                              Insights
                            </Link>
                            <Link
                              to={`/edit-event/${eid}`}
                              className="px-3 py-1.5 bg-indigo-650/10 hover:bg-indigo-650/20 border border-indigo-500/20 text-indigo-400 text-xs font-semibold rounded-lg"
                            >
                              Edit
                            </Link>
                            <button
                              onClick={() => handleRemoveEvent(eid)}
                              className="p-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-405 border border-red-500/20 rounded-lg cursor-pointer"
                              title="Delete Event"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

          </div>
        ) : (
          /* Attendee Dashboard Panels */
          <div className="space-y-10">
            {/* Split row: Active Reserved Agenda + recommended placeholder grid */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              
              {/* Left Column: Registered events list */}
              <div className="lg:col-span-2 bg-zinc-900 border border-zinc-800 p-6 sm:p-8 rounded-3xl shadow-xl space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-zinc-850 pb-4">
                  <div>
                    <h3 className="text-base font-bold text-zinc-100 tracking-wider uppercase">Your RSVP Agenda</h3>
                    <p className="text-xs text-zinc-450 font-normal mt-0.5">Below are seat claims registered under your attendee profile.</p>
                  </div>
                  <Link
                    id="dash-browse-catalog-btn"
                    to="/events"
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-505 hover:shadow-lg hover:shadow-indigo-600/10 text-white text-xs font-semibold rounded-xl flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>Browse Catalog</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>

                {loading ? (
                  <LoadingSpinner message="Consulting agenda logs..." />
                ) : eventsList.length === 0 ? (
                  <div className="text-center py-16 border-2 border-dashed border-zinc-800 rounded-3xl space-y-4 bg-zinc-950/10">
                    <CalendarIcon className="w-10 h-10 text-zinc-650 mx-auto" />
                    <div className="space-y-1 mx-auto max-w-xs">
                      <h4 className="text-sm font-bold text-zinc-300">No RSVP bookings yet</h4>
                      <p className="text-xs text-zinc-450 leading-relaxed font-semibold">Ready to explore dynamic conference workshops? Browse our listed experiences page today!</p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {eventsList.map(evt => {
                      const eid = evt.id || evt._id || "";
                      return (
                        <div key={eid} className="p-4 bg-zinc-950/40 border border-zinc-855 rounded-2xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 hover:border-zinc-700 transition-all">
                          <div className="flex items-start gap-4">
                            <div className="w-10 h-10 rounded-xl bg-indigo-505/10 border border-indigo-500/10 text-indigo-400 flex items-center justify-center font-bold flex-shrink-0">
                              <CalendarIcon className="w-5 h-5" />
                            </div>
                            <div className="min-w-0">
                              <span className="px-2 py-0.5 text-[9px] font-bold text-indigo-400 bg-indigo-500/10 border border-indigo-500/20 rounded-md uppercase tracking-wider block w-fit">
                                {evt.category}
                              </span>
                              <h4 className="text-sm font-bold text-zinc-100 mt-1 truncate">{evt.title}</h4>
                              <div className="flex items-center gap-3 text-xs text-zinc-500 mt-1 font-mono">
                                <span className="flex items-center gap-1">
                                  <MapPin className="w-3.5 h-3.5" />
                                  <span className="truncate">{evt.location}</span>
                                </span>
                              </div>
                            </div>
                          </div>
                          
                          <div className="flex items-center gap-2 pl-14 sm:pl-0 flex-shrink-0">
                            <Link
                              to={`/event/${eid}`}
                              className="px-3.5 py-2 bg-zinc-900 border border-zinc-800 hover:border-zinc-700 text-zinc-300 text-xs font-semibold rounded-lg"
                            >
                              Details
                            </Link>
                            <button
                              onClick={() => handleCancelReservation(eid)}
                              className="px-3 py-2 bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 rounded-lg text-xs font-semibold cursor-pointer"
                            >
                              Withdraw
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Right Column: Recommended placeholder block */}
              <div className="bg-zinc-900 border border-zinc-800 p-6 rounded-3xl shadow-xl h-fit space-y-5">
                <div className="border-b border-zinc-850 pb-3 flex items-center justify-between gap-2 text-indigo-400">
                  <div className="flex items-center gap-2">
                    <BookmarkCheck className="w-5 h-5" />
                    <h3 className="text-sm font-bold text-zinc-200 tracking-wider uppercase">Recommended For You</h3>
                  </div>
                  <Link 
                    id="dashboard-explore-recs-btn"
                    to="/recommendations" 
                    className="text-[10px] font-bold text-indigo-400 hover:text-indigo-300 uppercase tracking-wider font-mono"
                  >
                    View All &rarr;
                  </Link>
                </div>

                <p className="text-xs text-zinc-450 leading-relaxed font-medium">
                  Hand-selected gatherings dynamically matching your current attendee preferences.
                </p>

                {loading ? (
                  <div className="py-6 animate-pulse bg-zinc-950/40 rounded-xl" />
                ) : recommended.length === 0 ? (
                  <div className="p-4 rounded-xl border border-dashed border-zinc-850/60 bg-zinc-950/20 text-center space-y-1">
                    <p className="text-xs text-zinc-400 font-bold">No suggestions yet</p>
                    <p className="text-[10.5px] text-zinc-500 leading-normal">Customize interests on the Recommendations page to start matching.</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {recommended.map(rec => {
                      const eid = rec.eventId || "";
                      return (
                        <div key={eid} className="p-3.5 bg-zinc-950 rounded-2xl border border-zinc-850/60 hover:border-zinc-800 transition-all flex flex-col gap-3">
                          <div>
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[9px] font-bold text-indigo-400 bg-indigo-500/10 border border-indigo-500/10 px-1.5 py-0.5 rounded-md uppercase tracking-wider font-mono">
                                {rec.category}
                              </span>
                              <span className="text-[10.5px] font-mono font-bold text-indigo-350">{rec.score}% match</span>
                            </div>
                            <h4 className="text-xs font-bold text-zinc-205 mt-1.5 line-clamp-1">{rec.title}</h4>
                            <p className="text-[10px] leading-relaxed text-zinc-450 mt-1.5 italic line-clamp-2 bg-zinc-900/40 p-2 rounded-lg border border-zinc-850">
                              💡 {rec.reason}
                            </p>
                          </div>
                          
                          <div className="pt-2 border-t border-zinc-900 flex items-center justify-between">
                            <Link
                              to={`/event/${eid}`}
                              className="text-[10px] font-bold text-zinc-400 hover:text-zinc-200 uppercase tracking-widest flex items-center gap-0.5"
                            >
                              <span>Inspect</span>
                              <ChevronRight className="w-3.5 h-3.5" />
                            </Link>

                            <button
                              id={`dash-quick-reg-${eid}`}
                              onClick={() => handleQuickRegister(eid)}
                              className="px-2.5 py-1 bg-indigo-650 hover:bg-indigo-600 text-white text-[10px] font-bold font-mono rounded-lg transition-all cursor-pointer uppercase tracking-wider"
                            >
                              Quick RSVP
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

            </div>
          </div>
        )}

      </div>
    </div>
  );
}
