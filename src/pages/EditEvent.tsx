import React, { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { db, handleFirestoreError, OperationType } from "../firebase";
import { doc, getDoc, updateDoc } from "firebase/firestore";
import EventForm from "../components/EventForm";
import LoadingSpinner from "../components/LoadingSpinner";
import { ArrowLeft, Edit3 } from "lucide-react";
import { Event } from "../types";

export default function EditEvent() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();
  
  const [eventData, setEventData] = useState<Event | null>(null);
  const [fetching, setFetching] = useState(true);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    const fetchEvent = async () => {
      if (!id) return;
      try {
        setFetching(true);
        setErrorMsg("");

        const docRef = doc(db, "events", id);
        const docSnap = await getDoc(docRef);

        if (!docSnap.exists()) {
          setErrorMsg("The requested event listing was not found in the database directory.");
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
          organizerName: data.organizerName || "",
          status: data.status || "published",
          attendees: data.attendees || [],
          createdAt: data.createdAt || "",
          updatedAt: data.updatedAt || ""
        };

        setEventData(loaded);
      } catch (err) {
        console.error("Failed to load event for editing:", err);
        setErrorMsg("Failed to synchronize listing specifications from Firestore.");
      } finally {
        setFetching(false);
      }
    };

    fetchEvent();
  }, [id]);

  const handleUpdate = async (formData: Omit<Event, "attendees" | "organizerId">) => {
    if (!id || !user || !eventData) return;

    if (eventData.organizerId !== user.id) {
      setErrorMsg("Access Denied. Only the organizing owner of this listing can execute edits.");
      return;
    }

    try {
      setLoading(true);
      setErrorMsg("");

      const docRef = doc(db, "events", id);
      const updatePayload = {
        ...formData,
        updatedAt: new Date().toISOString()
      };

      try {
        await updateDoc(docRef, updatePayload);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `events/${id}`);
      }

      navigate("/dashboard");
    } catch (error: any) {
      console.error("Editing form update error:", error);
      setErrorMsg(error.message || "An error occurred while saving specifications.");
    } finally {
      setLoading(false);
    }
  };

  const isAuthorized = user && eventData && eventData.organizerId === user.id;

  if (fetching) {
    return (
      <div id="loading-edit-event" className="min-h-screen bg-[#050505] text-zinc-100 flex items-center justify-center">
        <LoadingSpinner message="Locking in database channels..." />
      </div>
    );
  }

  if (errorMsg || !eventData) {
    return (
      <div id="error-edit-event" className="min-h-screen bg-[#050505] text-zinc-100 flex flex-col items-center justify-center p-6">
        <div className="max-w-md w-full bg-zinc-900 border border-zinc-800 p-8 rounded-3xl text-center space-y-6">
          <div className="w-12 h-12 bg-red-500/10 border border-red-500/20 text-red-400 rounded-full flex items-center justify-center mx-auto">
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <p className="text-sm text-zinc-450">{errorMsg || "Requested session profile does not exist."}</p>
          <Link
            id="error-edit-back"
            to="/dashboard"
            className="inline-block px-5 py-2 px-4 bg-zinc-800 text-zinc-205 text-xs font-bold rounded-xl transition-all"
          >
            Back to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  if (!isAuthorized) {
    return (
      <div id="unauth-edit-event" className="min-h-screen bg-[#050505] text-zinc-100 flex flex-col items-center justify-center p-6">
        <div className="max-w-md w-full bg-zinc-900 border border-zinc-800 p-8 rounded-3xl text-center space-y-6">
          <div className="w-12 h-12 bg-red-500/10 border border-red-500/20 text-red-500 rounded-full flex items-center justify-center mx-auto">
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
            </svg>
          </div>
          <h2 className="text-lg font-bold">Operation Denied</h2>
          <p className="text-xs text-zinc-400">Only the organizing owner of this listing handles updates.</p>
          <Link
            id="unauth-edit-back"
            to="/dashboard"
            className="inline-block px-5 py-2.5 bg-indigo-650 hover:bg-indigo-500 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer"
          >
            Revert to Safety
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div id="edit-event-view" className="bg-[#050505] min-h-screen text-zinc-100 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto space-y-8 font-sans">
        {/* Navigation line */}
        <div className="flex items-center">
          <Link
            id="back-btn-edit-lnk"
            to="/dashboard"
            className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Discard & Back</span>
          </Link>
        </div>

        {/* Header Block */}
        <div className="space-y-2 pb-6 border-b border-zinc-850">
          <div className="flex items-center gap-3">
            <Edit3 className="w-8 h-8 text-indigo-400" />
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white leading-none">
              Modify Session Parameters
            </h1>
          </div>
          <p className="text-sm text-zinc-400 max-w-2xl font-medium">
            Keep schedules, locations, or descriptions current for your pre-registered attendees.
          </p>
        </div>

        <div className="bg-zinc-900 border border-zinc-800 p-6 sm:p-8 rounded-3xl shadow-xl">
          <EventForm
            initialData={eventData}
            onSubmit={handleUpdate}
            loading={loading}
            buttonText="Save Update Changes"
          />
        </div>
      </div>
    </div>
  );
}
