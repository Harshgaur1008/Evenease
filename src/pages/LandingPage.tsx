import React, { useState, useEffect } from "react";
import { useAuth } from "../context/AuthContext";
import { Link, useNavigate } from "react-router-dom";
import { Search, Calendar as CalendarIcon, MapPin, Tag, Users, AlertCircle, Database, Sparkles, ArrowRight, ShieldCheck, HelpCircle } from "lucide-react";
import { Event } from "../types";
import { collection, getDocs, doc, getDoc, updateDoc, query, where } from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "../firebase";
import LoadingSpinner from "../components/LoadingSpinner";

export default function LandingPage() {
  const { user, token, dbStatus } = useAuth();
  const navigate = useNavigate();

  const [featured, setFeatured] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [registerStatus, setRegisterStatus] = useState<Record<string, { success?: boolean; message: string; loading?: boolean }>>({});

  const fetchFeaturedEvents = async () => {
    try {
      setLoading(true);
      setErrorMsg("");

      const q = query(collection(db, "events"), where("status", "==", "published"));
      let querySnapshot;
      try {
        querySnapshot = await getDocs(q);
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, "events");
        return;
      }

      const fetched: Event[] = [];
      querySnapshot.forEach((docSnap) => {
        const d = docSnap.data();
        fetched.push({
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

      // Sort newest on top
      fetched.sort((a, b) => {
        const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return dateB - dateA;
      });

      // Only slice top 4 for the landing preview
      setFeatured(fetched.slice(0, 4));
    } catch (err) {
      console.error("Landing page fetch error:", err);
      setErrorMsg("Error loading showcase listings from Firestore.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFeaturedEvents();
  }, []);

  const handleRegister = async (eventId: string) => {
    if (!token || !user) {
      navigate("/login", { state: { message: "Please log in/register first to reserve your seat at this event." } });
      return;
    }

    if (user.role !== "attendee") {
      setRegisterStatus(prev => ({
        ...prev,
        [eventId]: { success: false, message: "Only attendees can register. Organizers can host!" }
      }));
      return;
    }

    try {
      setRegisterStatus(prev => ({ ...prev, [eventId]: { message: "Registering...", loading: true } }));
      
      const eventRef = doc(db, "events", eventId);
      const eventSnap = await getDoc(eventRef);
      if (!eventSnap.exists()) {
        throw new Error("Event records not found in database.");
      }

      const eventData = eventSnap.data();
      const currentAttendees = eventData.attendees || [];
      const capacity = eventData.maxAttendees || eventData.capacity || 100;

      if (currentAttendees.includes(user.id)) {
        setRegisterStatus(prev => ({
          ...prev,
          [eventId]: { success: false, message: "You have already registered for this experience!" }
        }));
        return;
      }

      if (currentAttendees.length >= capacity) {
        setRegisterStatus(prev => ({
          ...prev,
          [eventId]: { success: false, message: "This event is currently fully booked (reached maximum capacity)." }
        }));
        return;
      }

      const updatedAttendees = [...currentAttendees, user.id];

      try {
        await updateDoc(eventRef, {
          attendees: updatedAttendees
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `events/${eventId}`);
      }
      
      setRegisterStatus(prev => ({
        ...prev,
        [eventId]: { success: true, message: "Registered successfully! Your seat is reserved." }
      }));

      // Update local state immediately
      setFeatured(prev => prev.map(evt => {
        if (evt.id === eventId) {
          return { ...evt, attendees: updatedAttendees };
        }
        return evt;
      }));
    } catch (error: any) {
      const msg = error.message || "Could not register at this time.";
      setRegisterStatus(prev => ({
        ...prev,
        [eventId]: { success: false, message: msg }
      }));
    }
  };

  // Safe Date view helper
  const formatDateLegacy = (evt: Event) => {
    const val = evt.startDate || evt.date;
    if (!val) return "TBD";
    try {
      return new Date(val).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric"
      });
    } catch {
      return String(val);
    }
  };

  return (
    <div id="landing-main-view" className="bg-[#050505] min-h-screen text-zinc-105 pb-20 font-sans">
      
      {/* Sandbox health bar */}
      {dbStatus?.fallback && (
        <div id="sandbox-banner" className="bg-amber-500/10 border-b border-amber-500/20 py-3.5 px-4 animate-fadeIn">
          <div className="max-w-7xl mx-auto flex items-center justify-between flex-wrap gap-2.5 text-xs text-amber-200">
            <p className="flex items-center gap-2 font-medium">
              <AlertCircle className="w-4.5 h-4.5 text-amber-400 flex-shrink-0" />
              <span>
                <strong>Sandbox Mode Registered:</strong> Local state engine in operation. Feel free to create and publish listings instantly!
              </span>
            </p>
            <span className="font-mono bg-amber-500/20 border border-amber-500/25 rounded px-2.5 py-1 text-[10px] text-amber-300">
              Admin Trace: organizer@eventease.com / user123
            </span>
          </div>
        </div>
      )}

      {/* Hero Visual Section */}
      <div className="relative border-b border-zinc-850 py-24 sm:py-32 overflow-hidden bg-radial from-indigo-950/25 via-[#050505] to-[#050505]">
        <div className="absolute top-1/4 right-1/4 w-[500px] h-[500px] bg-indigo-650/10 rounded-full blur-[130px] pointer-events-none"></div>
        <div className="absolute -bottom-10 left-10 w-[300px] h-[300px] bg-purple-650/5 rounded-full blur-[100px] pointer-events-none"></div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <div className="max-w-3xl space-y-6">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 text-[10px] font-bold tracking-widest bg-indigo-505/10 border border-indigo-500/20 text-indigo-400 rounded-lg uppercase">
              ✨ Experience Orchestration
            </span>
            <h1 className="text-4xl sm:text-5.5.xl md:text-6.5xl font-extrabold tracking-tight leading-[1.05] text-white">
              Discover and host <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-300 via-indigo-100 to-purple-200">unforgettable gatherings</span>.
            </h1>
            <p className="text-sm sm:text-base text-zinc-400 leading-relaxed font-semibold max-w-2xl">
              EventEase streamlines session registrations, dynamic attendee lists, and schedule coordination. Empowering hosts and organizers with secure state-driven identity models.
            </p>

            <div className="pt-4 flex flex-wrap items-center gap-4">
              {user ? (
                <div className="flex items-center gap-4">
                  <Link
                    id="hero-dashboard-call"
                    to="/dashboard"
                    className="px-6 py-3.5 bg-indigo-600 hover:bg-indigo-554 text-white text-sm font-bold rounded-2xl shadow-xl shadow-indigo-600/10 hover:-translate-y-0.5 transition-all cursor-pointer"
                  >
                    Go to Workspace
                  </Link>
                  <span className="text-zinc-500 text-xs font-mono select-none">
                    Session active: <strong className="text-zinc-300">{user.name}</strong> ({user.role})
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-3">
                  <Link
                    id="hero-register-call"
                    to="/register"
                    className="px-6 py-3.5 bg-white hover:bg-zinc-200 text-black text-sm font-semibold rounded-2xl shadow-lg hover:-translate-y-0.5 transition-all cursor-pointer"
                  >
                    Get Started Free
                  </Link>
                  <Link
                    id="hero-login-call"
                    to="/login"
                    className="px-6 py-3.5 bg-zinc-900 hover:bg-zinc-805 text-zinc-300 text-sm font-semibold rounded-2xl border border-zinc-800 transition-all cursor-pointer"
                  >
                    Coordinators Log In
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Featured list / Quick explore portal */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-20">
        <div className="space-y-12">
          
          {/* Header row to browse all */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-zinc-850 pb-6">
            <div className="space-y-1">
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white flex items-center gap-2">
                <Sparkles className="w-5.5 h-5.5 text-indigo-400" />
                <span>Showcase Gatherings</span>
              </h2>
              <p className="text-xs text-zinc-450 font-medium">Explore hand-selected events, active workshops, or dynamic summits.</p>
            </div>
            
            <Link
              id="browse-all-catalog-lnk"
              to="/events"
              className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-indigo-400 hover:text-indigo-3 w-fit"
            >
              <span>Explore Entire Catalog</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {loading ? (
            <LoadingSpinner message="Locking in showcase arrays..." />
          ) : errorMsg ? (
            <div className="p-4 bg-red-500/10 border border-red-500/25 text-red-400 rounded-2xl text-xs font-medium">
              {errorMsg}
            </div>
          ) : featured.length === 0 ? (
            <div className="text-center py-16 bg-zinc-90 w/40 border border-zinc-850 p-8 rounded-3xl space-y-4">
              <CalendarIcon className="w-10 h-10 text-zinc-500 mx-auto" />
              <div className="space-y-1 mx-auto max-w-sm">
                <h4 className="text-sm font-bold text-zinc-200">No events published yet</h4>
                <p className="text-xs text-zinc-450 font-medium leading-relaxed">Let's create some awesome meetups! Only published listings will be shown here.</p>
              </div>
              <Link to="/dashboard" className="inline-block px-5 py-2.5 bg-indigo-600 hover:bg-indigo-505 text-white text-xs font-bold rounded-xl">
                Deploy Session Template
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {featured.map((evt) => {
                const eid = evt.id || evt._id || "";
                const rsvpState = registerStatus[eid];
                const isJoined = user && evt.attendees?.includes(user.id);
                const limit = evt.maxAttendees || 100;
                const priceStr = evt.ticketPrice === 0 ? "Free Access" : `$${evt.ticketPrice}`;

                return (
                  <div key={eid} className="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden hover:border-zinc-700 hover:shadow-xl transition-all flex flex-col h-full group">
                    <div className="relative aspect-video bg-zinc-950 overflow-hidden">
                      <img
                        src={evt.bannerImage || "https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=600"}
                        alt={evt.title}
                        referrerPolicy="no-referrer"
                        className="object-cover w-full h-full opacity-80 group-hover:scale-103 duration-300 transition-transform"
                      />
                      <span className="absolute top-3 left-3 px-2 py-0.5 text-[9px] font-bold text-indigo-400 bg-black/90 border border-indigo-555/20 rounded-md uppercase">
                        {evt.category}
                      </span>
                    </div>

                    <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                      <div className="space-y-1.5">
                        <span className="text-[10px] font-mono text-zinc-500 uppercase font-bold">{formatDateLegacy(evt)}</span>
                        <h4 className="text-sm font-bold text-zinc-100 group-hover:text-indigo-400 transition-colors line-clamp-1">{evt.title}</h4>
                        <p className="text-xs text-zinc-400 line-clamp-2 leading-relaxed h-8 font-normal">{evt.description}</p>
                      </div>

                      <div className="space-y-1.5 pt-3.5 border-t border-zinc-800/40 text-[11px] font-mono text-zinc-505">
                        <div className="flex items-center gap-1.5 truncate">
                          <MapPin className="w-3.5 h-3.5" />
                          <span className="truncate">{evt.location}</span>
                        </div>
                        <div className="flex items-start justify-between">
                          <span className="text-emerald-400 font-bold">{priceStr}</span>
                          <span>RSVPs: {evt.attendees?.length || 0}/{limit}</span>
                        </div>
                      </div>

                      <div className="space-y-2.5">
                        {isJoined ? (
                          <div className="w-full text-center py-2 px-3 bg-indigo-505/10 text-indigo-400 text-[11px] font-bold border border-indigo-500/20 rounded-xl">
                            ✓ Seat RSVP Claimed
                          </div>
                        ) : evt.attendees.length >= limit ? (
                          <div className="w-full text-center py-2 px-3 bg-[#0c0c0c] text-zinc-555 text-[11px] font-bold rounded-xl cursor-not-allowed">
                            Fully Booked
                          </div>
                        ) : (
                          <button
                            onClick={() => handleRegister(eid)}
                            disabled={rsvpState?.loading}
                            className="w-full py-2 bg-indigo-600 hover:bg-indigo-505 disabled:bg-indigo-600/50 text-white font-bold text-xs rounded-xl cursor-pointer transition-all uppercase tracking-wider"
                          >
                            {rsvpState?.loading ? "..." : "Reserve Spot"}
                          </button>
                        )}

                        {rsvpState && (
                          <p className={`text-[10px] text-center font-bold mt-1.5 ${rsvpState.success === false ? "text-rose-455" : "text-emerald-455"}`}>
                            {rsvpState.message}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

        </div>
      </div>

      {/* Trust sections */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-28">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 bg-zinc-900/40 border border-zinc-850 p-8 rounded-3xl">
          <div className="space-y-2">
            <h4 className="text-sm font-bold text-white uppercase tracking-wider">MERN & Firestore</h4>
            <p className="text-xs text-zinc-450 leading-relaxed font-medium">Engineered on top of secure, production-grade cloud services to facilitate instant identity verification and dynamic registrations.</p>
          </div>
          <div className="space-y-2 border-t md:border-t-0 md:border-l border-zinc-800 pt-6 md:pt-0 md:pl-8">
            <h4 className="text-sm font-bold text-white uppercase tracking-wider">Dynamic RSVP seatings</h4>
            <p className="text-xs text-zinc-450 leading-relaxed font-medium">Set precise maximum capacity bounds on any conference or Digital meeting to avoid overbooking seat registers.</p>
          </div>
          <div className="space-y-2 border-t md:border-t-0 md:border-l border-zinc-805 pt-6 md:pt-0 md:pl-8">
            <h4 className="text-sm font-bold text-white uppercase tracking-wider">Role Separation</h4>
            <p className="text-xs text-zinc-450 leading-relaxed font-medium">Distinctly separate attendee registration paths and organizer hosting toolkits using state-managed JWT routes.</p>
          </div>
        </div>
      </div>

    </div>
  );
}
