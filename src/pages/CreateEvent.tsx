import React, { useState } from "react";
import { useNavigate, Link, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { db, handleFirestoreError, OperationType } from "../firebase";
import { doc, collection, setDoc } from "firebase/firestore";
import EventForm from "../components/EventForm";
import { ArrowLeft, PlusCircle } from "lucide-react";
import { Event } from "../types";

export default function CreateEvent() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const initialAiData = location.state?.aiEventData || {};

  const handleCreate = async (formData: Omit<Event, "attendees" | "organizerId">) => {
    if (!user) {
      setErrorMsg("Must be authenticated to publish events.");
      return;
    }

    if (user.role !== "organizer") {
      setErrorMsg("Unauthorized task. Only event organizers are authorized to publish lists.");
      return;
    }

    try {
      setLoading(true);
      setErrorMsg("");

      const eventsCol = collection(db, "events");
      // Pre-generate doc to get ID
      const eventDocRef = doc(eventsCol);
      
      const newEventPayload: Event = {
        ...formData,
        id: eventDocRef.id,
        _id: eventDocRef.id,
        organizerId: user.id,
        organizerName: user.name || "Unknown Organizer",
        attendees: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      try {
        await setDoc(eventDocRef, newEventPayload);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `events/${eventDocRef.id}`);
      }

      navigate("/dashboard");
    } catch (error: any) {
      console.error("Failed creating dynamic event listings:", error);
      setErrorMsg(error.message || "An unexpected error occurred during creation.");
    } finally {
      setLoading(false);
    }
  };

  if (!user || user.role !== "organizer") {
    return (
      <div id="unauthorized-create-page" className="min-h-screen bg-[#050505] text-zinc-100 flex flex-col items-center justify-center p-6">
        <div className="max-w-md w-full text-center space-y-6 bg-zinc-900 border border-zinc-800 p-8 rounded-3xl">
          <div className="w-16 h-16 bg-red-500/10 border border-red-500/25 rounded-2xl flex items-center justify-center mx-auto text-red-400">
            <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <div className="space-y-2">
            <h2 className="text-xl font-bold tracking-tight">Access Restricted</h2>
            <p className="text-sm font-medium text-zinc-400">
              Only authorized Organizer profiles can setup new event sessions.
            </p>
          </div>
          <Link
            id="restricted-home-redirect"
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
    <div id="create-event-view" className="bg-[#050505] min-h-screen text-zinc-100 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto space-y-8">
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
        <div className="space-y-2 pb-6 border-b border-zinc-850">
          <div className="flex items-center gap-3">
            <PlusCircle className="w-8 h-8 text-indigo-400 animate-pulse" />
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white leading-none">
              Publish New Gathering
            </h1>
          </div>
          <p className="text-sm text-zinc-400 max-w-2xl font-medium">
            Plan, customize, set constraints, and instantly broadcast your event on EventEase platforms.
          </p>
        </div>

        {errorMsg && (
          <div id="create-error-panel" className="p-4 bg-red-500/10 border border-red-500/20 text-red-400 rounded-2xl text-sm font-medium">
            {errorMsg}
          </div>
        )}

        <div className="bg-zinc-900 border border-zinc-800 p-6 sm:p-8 rounded-3xl shadow-xl">
          <EventForm initialData={initialAiData} onSubmit={handleCreate} loading={loading} buttonText="Publish Live Event" />
        </div>
      </div>
    </div>
  );
}
