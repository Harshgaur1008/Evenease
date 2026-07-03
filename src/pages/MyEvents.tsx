import React, { useState, useEffect } from "react";
import { useAuth } from "../context/AuthContext";
import { Link, useNavigate } from "react-router-dom";
import { db, handleFirestoreError, OperationType } from "../firebase";
import { collection, getDocs, doc, deleteDoc, query, where, updateDoc, getDoc } from "firebase/firestore";
import EventCard from "../components/EventCard";
import LoadingSpinner from "../components/LoadingSpinner";
import { Sparkles, Calendar, PlusCircle, ArrowLeft, Trash2, Heart, ShieldCheck, Ticket, Users } from "lucide-react";
import { Event } from "../types";

export default function MyEvents() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [myEvents, setMyEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const loadPersonalEvents = async () => {
    if (!user) return;
    try {
      setLoading(true);
      setErrorMsg("");

      let q;
      if (user.role === "organizer") {
        q = query(collection(db, "events"), where("organizerId", "==", user.id));
      } else {
        q = query(collection(db, "events"), where("attendees", "array-contains", user.id));
      }

      let querySnapshot;
      try {
        querySnapshot = await getDocs(q);
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, "events");
        return;
      }

      const list: Event[] = [];
      querySnapshot.forEach((docSnap) => {
        const data = docSnap.data();
        list.push({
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
          organizerName: data.organizerName || "",
          status: data.status || "published",
          attendees: data.attendees || [],
          createdAt: data.createdAt || ""
        });
      });

      // Sort newest created on top
      list.sort((a, b) => {
        const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return dateB - dateA;
      });

      setMyEvents(list);
    } catch (err) {
      console.error("Failed loading personal dashboard streams:", err);
      setErrorMsg("Failed to synchronize listing feeds.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      loadPersonalEvents();
    } else {
      navigate("/login");
    }
  }, [user]);

  // Handle delete authored event
  const handleDelete = async (id: string) => {
    if (!window.confirm("Are you sure you want to cancel and delete this event listing? This cannot be undone!")) return;
    try {
      const docRef = doc(db, "events", id);
      try {
        await deleteDoc(docRef);
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `events/${id}`);
      }

      setSuccessMsg("Listing effectively deleted.");
      setMyEvents(prev => prev.filter(e => e.id !== id));
    } catch (err: any) {
      setErrorMsg(err.message || "Could not delete event listing.");
    }
  };

  if (!user) return null;

  return (
    <div id="my-events-view" className="bg-[#050505] min-h-screen text-zinc-100 py-12 px-4 sm:px-6 lg:px-8 font-sans">
      <div className="max-w-6xl mx-auto space-y-8">
        
        {/* Navigation back and notices actions */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-zinc-850">
          <div className="space-y-1">
            <Link
              id="my-events-dashboard-back"
              to="/dashboard"
              className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400 hover:text-white transition-colors mb-2"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Dashboard Home</span>
            </Link>
            <h1 className="text-2xl sm:text-3.5xl font-extrabold text-white tracking-tight leading-none flex items-center gap-2.5">
              {user.role === "organizer" ? (
                <>
                  <ShieldCheck className="w-8 h-8 text-indigo-400 animate-pulse" />
                  <span>My Configured Listings</span>
                </>
              ) : (
                <>
                  <Ticket className="w-8 h-8 text-emerald-400 animate-pulse" />
                  <span>My RSVP Bookings</span>
                </>
              )}
            </h1>
            <p className="text-xs text-zinc-450 font-medium">
              {user.role === "organizer"
                ? "Oversee listed draft configurations, published slots or complete gathers catalog."
                : "Manage reserved admittance claims, stream links or seat schedule releases."}
            </p>
          </div>

          {/* Quick Action Button for Organizer to create */}
          {user.role === "organizer" && (
            <Link
              id="quick-create-my-events-btn"
              to="/create-event"
              className="px-5 py-3 bg-indigo-600 hover:bg-indigo-505 text-white text-xs font-bold rounded-xl shadow-lg flex items-center gap-2 hover:-translate-y-0.5 active:scale-95 transition-all cursor-pointer"
            >
              <PlusCircle className="w-4.5 h-4.5" />
              <span>Publish Gathering</span>
            </Link>
          )}
        </div>

        {/* Notices */}
        {(errorMsg || successMsg) && (
          <div className="space-y-2">
            {errorMsg && (
              <div id="my-events-toast-err" className="p-4 bg-red-500/10 border border-red-500/20 text-red-400 rounded-2xl text-xs font-medium">
                {errorMsg}
              </div>
            )}
            {successMsg && (
              <div id="my-events-toast-ok" className="p-4 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded-2xl text-xs font-medium">
                {successMsg}
              </div>
            )}
          </div>
        )}

        {/* List Grid */}
        {loading ? (
          <LoadingSpinner message="Consulting personal registry..." />
        ) : myEvents.length === 0 ? (
          <div id="my-events-empty-plate" className="text-center py-20 bg-zinc-900/40 border border-zinc-850 p-8 rounded-3xl space-y-5">
            <div className="w-12 h-12 bg-zinc-800 rounded-2xl flex items-center justify-center mx-auto text-zinc-450">
              <Calendar className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-zinc-200">No events found</h3>
              <p className="text-xs text-zinc-450 font-medium max-w-sm mx-auto">
                {user.role === "organizer"
                  ? "You have not initialized any session templates yet. Start listing now!"
                  : "You have not reserved any seat registrations yet. Explore the catalog!"}
              </p>
            </div>
            {user.role === "organizer" ? (
              <Link
                id="my-events-create-shortcut"
                to="/create-event"
                className="inline-block px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer"
              >
                Create Event Now
              </Link>
            ) : (
              <Link
                id="my-events-browse-shortcut"
                to="/events"
                className="inline-block px-5 py-2.5 bg-zinc-800 hover:bg-zinc-750 text-zinc-200 text-xs font-bold rounded-xl transition-all cursor-pointer"
              >
                Browse Catalog
              </Link>
            )}
          </div>
        ) : (
          <div id="my-events-card-grid" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {myEvents.map((evt) => {
              const eventId = evt._id || evt.id;
              return (
                <div key={eventId} className="bg-zinc-900/40 border border-zinc-850 rounded-3xl p-1 flex flex-col justify-between">
                  <EventCard
                    event={evt}
                    currentUserId={user.id}
                    onDelete={user.role === "organizer" ? handleDelete : undefined}
                  />
                  
                  <div className="px-5 pb-5 pt-3 border-t border-zinc-850 flex justify-end gap-2 text-center">
                    {user.role === "organizer" ? (
                      <Link
                        to={`/event/${eventId}/registrations`}
                        className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 transition-colors uppercase tracking-wider cursor-pointer"
                      >
                        <Users className="w-3.5 h-3.5" />
                        <span>Registrations & Check-In</span>
                      </Link>
                    ) : (
                      <Link
                        to="/my-tickets"
                        className="w-full py-2.5 bg-zinc-800 hover:bg-zinc-750 text-zinc-105 border border-zinc-700/50 text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 transition-colors uppercase tracking-wider cursor-pointer"
                      >
                        <Ticket className="w-3.5 h-3.5 text-indigo-400" />
                        <span>View Entry Pass Wallet</span>
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

      </div>
    </div>
  );
}
