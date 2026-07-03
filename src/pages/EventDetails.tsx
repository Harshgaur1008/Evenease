import React, { useState, useEffect } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { db, handleFirestoreError, OperationType } from "../firebase";
import { doc, getDoc, updateDoc, deleteDoc } from "firebase/firestore";
import LoadingSpinner from "../components/LoadingSpinner";
import {
  Calendar,
  MapPin,
  Users,
  Tag,
  Clock,
  DollarSign,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  Trash2,
  Edit,
  ExternalLink,
  ShieldCheck,
  Sparkles,
  MessageSquare
} from "lucide-react";
import { Event } from "../types";

export default function EventDetails() {
  const { id } = useParams<{ id: string }>();
  const { user, token } = useAuth();
  const navigate = useNavigate();

  const [event, setEvent] = useState<Event | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [similarEvents, setSimilarEvents] = useState<any[]>([]);

  const fetchSimilar = async () => {
    if (!id) return;
    try {
      const res = await fetch(`/api/recommendations/similar/${id}`);
      if (res.ok) {
        const data = await res.json();
        setSimilarEvents(data);
      }
    } catch (err) {
      console.error("Failed to load similar events:", err);
    }
  };

  const fetchEventDetails = async () => {
    if (!id) return;
    try {
      setLoading(true);
      setErrorMsg("");

      const docRef = doc(db, "events", id);
      const docSnap = await getDoc(docRef);

      if (!docSnap.exists()) {
        setErrorMsg("This event listing was not found or has been removed from the directory.");
        return;
      }

      const data = docSnap.data();
      const loaded: Event = {
        id: docSnap.id,
        _id: docSnap.id,
        title: data.title || "",
        description: data.description || "",
        category: data.category || "General",
        location: data.location || "",
        eventType: data.eventType || "offline",
        startDate: data.startDate || data.date || "",
        endDate: data.endDate || data.date || "",
        maxAttendees: data.maxAttendees || data.capacity || 100,
        ticketPrice: data.ticketPrice || 0,
        bannerImage: data.bannerImage || data.image || "",
        organizerId: data.organizerId || "",
        organizerName: data.organizerName || "System Organizer",
        status: data.status || "published",
        attendees: data.attendees || [],
        createdAt: data.createdAt || "",
        updatedAt: data.updatedAt || ""
      };

      setEvent(loaded);
    } catch (err) {
      console.error("Failed to fetch event document details:", err);
      setErrorMsg("Error synchronization listing records.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEventDetails();
    fetchSimilar();
  }, [id]);

  // Handle RSVP action
  const handleRSVP = async () => {
    if (!id || !user || !event || !token) return;
    
    // Check role constraint: only attendees can RSVP to avoid organizer clutter (or let organizers join too if they want, but attendees is standard!)
    if (user.role !== "attendee") {
      setErrorMsg("Only attendees can register and claim seats.");
      return;
    }

    const currentAttendees = event.attendees || [];
    const limit = event.maxAttendees || 100;

    if (currentAttendees.includes(user.id)) {
      setErrorMsg("You have already RSVP'd for this experience!");
      return;
    }

    if (currentAttendees.length >= limit) {
      setErrorMsg("This event is currently fully booked (reached maximum capacity).");
      return;
    }

    try {
      setActionLoading(true);
      setErrorMsg("");
      setSuccessMsg("");

      // 1. Issue tickets and passes via Express Backend API (generates QR base64 asynchronously)
      const expressRes = await fetch(`/api/registrations/${id}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
          "X-User-Role": user?.role || "attendee"
        },
        body: JSON.stringify({
          title: event.title,
          description: event.description || "",
          location: event.location,
          category: event.category || "General",
          capacity: event.maxAttendees || event.capacity || 100,
          image: event.bannerImage || event.image || "",
          ticketPrice: event.ticketPrice || 0,
          date: event.startDate || event.date || new Date().toISOString(),
          organizerId: event.organizerId || "system"
        })
      });
      const expressData = await expressRes.json();
      if (!expressRes.ok) {
        throw new Error(expressData.message || "Failed to commit registration with Ticketing system.");
      }

      // 2. Synchronize listing attendees in Firestore Cloud Storage
      const updated = [...currentAttendees, user.id];
      const docRef = doc(db, "events", id);

      try {
        await updateDoc(docRef, { attendees: updated });
      } catch (err) {
        // Even if Firestore fails (or in narrow sandbox scopes), we let the UI updated successfully since Express succeeded
        console.warn("Firestore sync update was bypassed or skipped:", err);
      }

      setSuccessMsg("Success! Your seat registration is locked. Access card generated under My RSVPs!");
      setEvent(prev => prev ? { ...prev, attendees: updated } : null);
    } catch (error: any) {
      setErrorMsg(error.message || "Could not register seat RSVP.");
    } finally {
      setActionLoading(false);
    }
  };

  // Withdraw RSVP action
  const handleCancelRSVP = async () => {
    if (!id || !user || !event || !token) return;

    try {
      setActionLoading(true);
      setErrorMsg("");
      setSuccessMsg("");

      // 1. Invalidate pass records in Backend Express API
      const expressRes = await fetch(`/api/registrations/${id}`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${token}`,
          "X-User-Role": user?.role || "attendee"
        }
      });
      const expressData = await expressRes.json();
      if (!expressRes.ok) {
        throw new Error(expressData.message || "Failed to cancel ticket reservations.");
      }

      // 2. Withdraw guest claims from Firestore Cloud Storage
      const currentAttendees = event.attendees || [];
      const updated = currentAttendees.filter((uid) => uid !== user.id);
      const docRef = doc(db, "events", id);

      try {
        await updateDoc(docRef, { attendees: updated });
      } catch (err) {
        console.warn("Firestore sync cancel was bypassed:", err);
      }

      setSuccessMsg("Your seat reservation and digital access cards have been cancelled.");
      setEvent(prev => prev ? { ...prev, attendees: updated } : null);
    } catch (error: any) {
      setErrorMsg(error.message || "Could not cancel seat reservation.");
    } finally {
      setActionLoading(false);
    }
  };

  // Delete/Cancel listing
  const handleDeleteListing = async () => {
    if (!id || !event) return;
    if (!window.confirm("Are you sure you want to cancel and remove this session schedule from the directory?")) return;

    try {
      setActionLoading(true);
      setErrorMsg("");

      const docRef = doc(db, "events", id);
      try {
        await deleteDoc(docRef);
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `events/${id}`);
      }

      navigate("/dashboard");
    } catch (error: any) {
      setErrorMsg(error.message || "Failed to remove listing.");
      setActionLoading(false);
    }
  };

  // Helper formats
  const formatDateTime = (dateStr: string) => {
    if (!dateStr) return "TBD";
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
      });
    } catch {
      return dateStr;
    }
  };

  if (loading) {
    return (
      <div id="details-loading-screen" className="min-h-screen bg-[#050505] text-zinc-100 flex items-center justify-center">
        <LoadingSpinner message="Locking in experience vectors..." />
      </div>
    );
  }

  if (errorMsg && !event) {
    return (
      <div id="details-error-screen" className="min-h-screen bg-[#050505] text-zinc-100 flex flex-col items-center justify-center p-6 font-sans">
        <div className="max-w-md w-full bg-zinc-900 border border-zinc-800 p-8 rounded-3xl text-center space-y-6">
          <div className="w-12 h-12 bg-red-500/10 border border-red-500/20 text-red-400 rounded-full flex items-center justify-center mx-auto">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold">Unmapped Resource</h2>
          <p className="text-xs text-zinc-400">{errorMsg}</p>
          <Link
            id="details-error-back"
            to="/"
            className="inline-block px-5 py-2.5 bg-indigo-600 text-white text-xs font-semibold rounded-xl"
          >
            Revert to Listings
          </Link>
        </div>
      </div>
    );
  }

  if (!event) return null;

  const isOwner = user && event.organizerId === user.id;
  const isJoined = user ? event.attendees?.includes(user.id) : false;
  const totalAttendees = event.attendees?.length || 0;
  const limitValue = event.maxAttendees || 100;
  const spotsRemaining = Math.max(0, limitValue - totalAttendees);
  const isSoldOut = spotsRemaining === 0;

  const statusColors = {
    draft: "bg-amber-500/10 text-amber-400 border-amber-400/20",
    published: "bg-emerald-500/10 text-emerald-400 border-emerald-400/20",
    completed: "bg-zinc-500/10 text-zinc-400 border-zinc-400/20",
    cancelled: "bg-red-500/10 text-red-400 border-red-400/20"
  };

  return (
    <div id="event-details-view" className="bg-[#050505] min-h-screen text-zinc-100 py-12 px-4 sm:px-6 lg:px-8 font-sans">
      <div className="max-w-5xl mx-auto space-y-8">
        {/* Back Link */}
        <div className="flex items-center">
          <Link
            id="details-back-btn"
            to="/"
            className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400 hover:text-white transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Discover Events</span>
          </Link>
        </div>

        {/* Success/Error Toast Message Block */}
        {(errorMsg || successMsg) && (
          <div className="space-y-3">
            {errorMsg && (
              <div id="details-alert-error" className="p-4 bg-red-500/10 border border-red-500/20 text-red-400 rounded-2xl flex items-center gap-2.5 text-sm">
                <AlertCircle className="w-5 h-5 flex-shrink-0" />
                <span className="font-medium">{errorMsg}</span>
              </div>
            )}
            {successMsg && (
              <div id="details-alert-success" className="p-4 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded-2xl flex items-center gap-2.5 text-sm">
                <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
                <span className="font-medium">{successMsg}</span>
              </div>
            )}
          </div>
        )}

        {/* Master Details Panel split */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          
          {/* Main info Column left */}
          <div className="lg:col-span-2 space-y-8">
            <div className="bg-zinc-900 border border-zinc-800/85 rounded-3xl overflow-hidden shadow-xl">
              {/* Banner Area */}
              <div className="relative aspect-video w-full bg-zinc-950">
                <img
                  src={event.bannerImage || "https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=1200"}
                  alt={event.title}
                  referrerPolicy="no-referrer"
                  className="object-cover w-full h-full opacity-90"
                />
                <div className="absolute top-4 left-4 flex gap-2">
                  <span className="px-3 py-1.5 text-xs font-bold bg-[#0c0c0c]/85 rounded-xl border border-indigo-500/20 text-indigo-400 uppercase tracking-widest flex items-center gap-1">
                    <Tag className="w-3.5 h-3.5" />
                    {event.category}
                  </span>
                  <span className="px-3 py-1.5 text-xs font-bold bg-[#0c0c0c]/85 rounded-xl border border-amber-500/20 text-amber-400 uppercase tracking-widest">
                    {event.eventType}
                  </span>
                </div>
                <div className="absolute top-4 right-4">
                  <span className={`px-3 py-1.5 text-xs font-bold uppercase rounded-xl border bg-[#050505]/95 backdrop-blur-md ${statusColors[event.status as keyof typeof statusColors] || statusColors.published}`}>
                    {event.status}
                  </span>
                </div>
              </div>

              {/* Title & Description body */}
              <div className="p-6 sm:p-8 space-y-6">
                <div className="space-y-3">
                  <span className="text-xs font-mono font-semibold tracking-widest uppercase text-zinc-500 block">
                    Published: {new Date(event.createdAt || "").toLocaleDateString()}
                  </span>
                  <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight leading-snug">
                    {event.title}
                  </h1>
                </div>

                <div className="space-y-4 pt-4 border-t border-zinc-800/60">
                  <h3 className="text-sm font-bold text-zinc-300 tracking-wider uppercase">Event Overview</h3>
                  <p className="text-sm text-zinc-400 leading-relaxed font-normal whitespace-pre-wrap">
                    {event.description}
                  </p>
                </div>

                {/* Similar Events Section */}
                {similarEvents && similarEvents.length > 0 && (
                  <div className="space-y-4 pt-6 mt-6 border-t border-zinc-800/60">
                    <h3 className="text-sm font-bold text-zinc-300 tracking-wider uppercase flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-indigo-400 animate-pulse" />
                      <span>Similar Experiences</span>
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {similarEvents.map(sim => (
                        <Link
                          id={`similar-evt-card-${sim.eventId}`}
                          key={sim.eventId}
                          to={`/event/${sim.eventId}`}
                          className="p-4 rounded-xl bg-zinc-950 border border-zinc-850 hover:border-zinc-700 transition-all flex flex-col justify-between"
                        >
                          <div className="space-y-2">
                            <div className="flex justify-between items-center gap-2">
                              <span className="text-[9px] font-bold text-indigo-400 bg-indigo-500/10 px-2 py-0.5 rounded-md uppercase tracking-wider font-mono">
                                {sim.category}
                              </span>
                              <span className="text-[10.5px] font-mono text-indigo-350 font-semibold">{sim.score}% similar</span>
                            </div>
                            <h4 className="text-xs font-bold text-zinc-200 line-clamp-1">{sim.title}</h4>
                            <p className="text-[10px] leading-relaxed text-zinc-450 line-clamp-2 italic">
                              💡 {sim.reason}
                            </p>
                          </div>
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Quick Stats Panel Right */}
          <div className="space-y-6">
            <div className="bg-zinc-900 border border-zinc-800/85 p-6 rounded-3xl shadow-xl space-y-6">
              <h2 className="text-base font-bold text-zinc-250 tracking-wide uppercase border-b border-zinc-850 pb-3">
                Experience Details
              </h2>

              <div className="space-y-4">
                {/* Dates info */}
                <div className="flex gap-3">
                  <div className="w-10 h-10 rounded-xl bg-indigo-505/10 border border-indigo-500/10 flex items-center justify-center text-indigo-400 flex-shrink-0">
                    <Calendar className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-[11px] font-mono font-bold uppercase tracking-wider text-zinc-500">Starts Schedule</h4>
                    <p className="text-xs font-medium text-zinc-300 mt-0.5 whitespace-nowrap">
                      {formatDateTime(event.startDate)}
                    </p>
                  </div>
                </div>

                <div className="flex gap-3">
                  <div className="w-10 h-10 rounded-xl bg-orange-500/10 border border-orange-500/10 flex items-center justify-center text-orange-400 flex-shrink-0">
                    <Clock className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-[11px] font-mono font-bold uppercase tracking-wider text-zinc-500">Concluding slot</h4>
                    <p className="text-xs font-medium text-zinc-300 mt-0.5 whitespace-nowrap">
                      {formatDateTime(event.endDate)}
                    </p>
                  </div>
                </div>

                {/* Location */}
                <div className="flex gap-3 pt-2">
                  <div className="w-10 h-10 rounded-xl bg-[#0c0c0c] border border-zinc-800 flex items-center justify-center text-indigo-400 flex-shrink-0">
                    <MapPin className="w-5 h-5" />
                  </div>
                  <div className="flex-grow min-w-0">
                    <h4 className="text-[11px] font-mono font-bold uppercase tracking-wider text-zinc-500">Venue System</h4>
                    {event.eventType === "online" ? (
                      <a
                        href={event.location.startsWith("http") ? event.location : `https://${event.location}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs font-semibold text-indigo-400 hover:underline flex items-center gap-1 mt-0.5 group"
                      >
                        <span className="truncate">Digital Room Access</span>
                        <ExternalLink className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
                      </a>
                    ) : (
                      <p className="text-xs font-medium text-zinc-300 mt-0.5 truncate">
                        {event.location}
                      </p>
                    )}
                  </div>
                </div>

                {/* Pricing */}
                <div className="flex gap-3 pt-2">
                  <div className="w-10 h-10 rounded-xl bg-[#0c0c0c] border border-zinc-800 flex items-center justify-center text-emerald-400 flex-shrink-0">
                    <DollarSign className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-[11px] font-mono font-bold uppercase tracking-wider text-zinc-500">Admittance Cost</h4>
                    <p className="text-xs font-extrabold text-emerald-400 tracking-wide mt-0.5">
                      {event.ticketPrice === 0 ? "Free Access Pass" : `$${event.ticketPrice} per ticket`}
                    </p>
                  </div>
                </div>

                {/* Capacity check */}
                <div className="flex gap-3 pt-2">
                  <div className="w-10 h-10 rounded-xl bg-[#0c0c0c] border border-zinc-800 flex items-center justify-center text-teal-400 flex-shrink-0">
                    <Users className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-[11px] font-mono font-bold uppercase tracking-wider text-zinc-500">Reservation Capacity</h4>
                    <p className="text-xs font-medium text-zinc-300 mt-0.5">
                      {event.attendees?.length || 0} / {limitValue} seats claimed
                    </p>
                    <p className="text-[10px] text-zinc-450 mt-0.5">
                      {spotsRemaining} seat slots available
                    </p>
                  </div>
                </div>

                {/* Organizer */}
                {event.organizerName && (
                  <div className="flex gap-3 pt-2 border-t border-zinc-800/40">
                    <div className="w-10 h-10 rounded-xl bg-zinc-800 border border-zinc-700/50 flex items-center justify-center font-bold text-sm text-zinc-300 flex-shrink-0">
                      {event.organizerName.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <h4 className="text-[11px] font-mono font-bold uppercase tracking-wider text-zinc-500">Coordinator</h4>
                      <p className="text-xs font-semibold text-zinc-200 mt-0.5">
                        {event.organizerName}
                      </p>
                      {isOwner && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-indigo-400 mt-0.5 uppercase tracking-wider select-none">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>Owner</span>
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Action Buttons Zone */}
              <div className="pt-4 border-t border-zinc-800/50 space-y-3">
                
                {/* 1. Attendee State handlers */}
                {user && user.role === "attendee" && (
                  <>
                    {isJoined ? (
                      <div className="space-y-3">
                        {(event.status === "completed" || (event.startDate && new Date(event.startDate) < new Date())) && (
                          <Link
                            to={`/event/${id}/feedback`}
                            className="w-full py-3 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-extrabold text-xs rounded-2xl transition-all flex items-center justify-center gap-1.5 uppercase tracking-wider shadow-lg shadow-emerald-500/10 cursor-pointer text-center"
                            id="details-feedback-btn"
                          >
                            <MessageSquare className="w-4 h-4" />
                            <span>Submit Event Feedback</span>
                          </Link>
                        )}
                        <button
                          id="details-cancel-rsvp-btn"
                          onClick={handleCancelRSVP}
                          disabled={actionLoading}
                          className="w-full py-3 bg-red-500/10 hover:bg-red-500/25 border border-red-500/30 text-red-400 hover:text-red-300 font-bold text-xs rounded-2xl transition-all duration-150 cursor-pointer flex items-center justify-center gap-1.5 uppercase tracking-wider"
                        >
                          {actionLoading ? "Updating..." : "Withdraw Seat claim"}
                        </button>
                      </div>
                    ) : isSoldOut ? (
                      <div className="w-full py-3 bg-zinc-950 border border-zinc-850 text-zinc-450 text-center text-xs font-bold rounded-2xl uppercase tracking-wider cursor-not-allowed">
                        Fully Booked
                      </div>
                    ) : (
                      <button
                        id="details-rsvp-btn"
                        onClick={handleRSVP}
                        disabled={actionLoading || event.status === "cancelled"}
                        className="w-full py-3 bg-indigo-650 hover:bg-indigo-655 text-white shadow-xl shadow-indigo-600/10 font-bold text-xs rounded-2xl transition-all hover:-translate-y-0.5 active:scale-95 duration-100 cursor-pointer text-center uppercase tracking-wider flex items-center justify-center gap-1.5"
                      >
                        {actionLoading ? "Registering..." : `RSVP Claim Seat`}
                      </button>
                    )}
                  </>
                )}

                {/* 2. Organizer State handlers */}
                {user && user.role === "organizer" && (
                  <>
                    {isOwner ? (
                      <div className="space-y-2.5">
                        <Link
                          id="details-owner-edit"
                          to={`/edit-event/${id}`}
                          className="w-full py-3 bg-indigo-600 hover:bg-indigo-505 text-white font-bold text-xs rounded-2xl transition-all flex items-center justify-center gap-2 cursor-pointer uppercase tracking-wider"
                        >
                          <Edit className="w-3.5 h-3.5" />
                          <span>Edit Configuration</span>
                        </Link>
                        <button
                          id="details-owner-delete"
                          onClick={handleDeleteListing}
                          disabled={actionLoading}
                          className="w-full py-3 bg-red-500/5 hover:bg-red-500/10 border border-red-500/20 text-red-400 font-bold text-xs rounded-2xl transition-all flex items-center justify-center gap-2 cursor-pointer uppercase tracking-wider"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Cancel Gathering</span>
                        </button>
                      </div>
                    ) : (
                      <div className="p-3 bg-zinc-950 border border-zinc-850 rounded-2xl text-center text-xs text-zinc-450 font-medium">
                        View interface active. (Reservations restricted to Attendees)
                      </div>
                    )}
                  </>
                )}

                {/* 3. Non-logged in state */}
                {!user && (
                  <div className="space-y-3 p-1">
                    <p className="text-[11px] text-zinc-450 text-center leading-relaxed">
                      Secure an authenticated User profile to claim reserved seat access.
                    </p>
                    <Link
                      id="details-signin-redirect"
                      to="/login"
                      className="w-full py-3 bg-zinc-800 hover:bg-zinc-750 text-zinc-150 font-bold text-xs rounded-2xl transition-all flex items-center justify-center cursor-pointer uppercase tracking-wider"
                    >
                      Log In to Reserve Spot
                    </Link>
                  </div>
                )}
              </div>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}
