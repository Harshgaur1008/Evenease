import React from "react";
import { Link } from "react-router-dom";
import { Calendar, MapPin, Users, Tag, CheckCircle2, AlertCircle, Edit, DollarSign } from "lucide-react";
import { Event } from "../types";

interface EventCardProps {
  key?: string;
  event: Event;
  currentUserId?: string;
  onDelete?: (id: string) => void;
  isOrganizer?: boolean;
}

export default function EventCard({ event, currentUserId, onDelete, isOrganizer = false }: EventCardProps) {
  const eventId = event.id || event._id || "";
  const isOwner = event.organizerId === currentUserId;
  const isJoined = currentUserId ? event.attendees?.includes(currentUserId) : false;
  
  // Format price
  const priceDisplay = event.ticketPrice === 0 ? "Free" : `$${event.ticketPrice}`;

  // Format date helper
  const formatDate = (dateStr: string | Date | undefined) => {
    if (!dateStr) return "TBD";
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric"
      });
    } catch {
      return String(dateStr);
    }
  };

  const formattedDate = event.startDate ? formatDate(event.startDate) : formatDate(event.date);

  // Status color map
  const statusColors = {
    draft: "bg-amber-500/10 text-amber-400 border-amber-500/20",
    published: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
    completed: "bg-zinc-500/10 text-zinc-400 border-zinc-500/20",
    cancelled: "bg-red-500/10 text-red-500 border-red-500/20"
  };

  const statusVal = event.status || "published";

  // Category visual tag map
  const categoryColor = "bg-indigo-500/10 text-indigo-300 border-indigo-500/20";

  const totalAttendees = event.attendees?.length || 0;
  const limitValue = event.maxAttendees ?? event.capacity ?? 100;
  const remaining = Math.max(0, limitValue - totalAttendees);

  return (
    <div
      id={`event-card-${eventId}`}
      className="group relative flex flex-col bg-zinc-900 border border-zinc-800 hover:border-zinc-700 rounded-3xl overflow-hidden shadow-xl hover:shadow-2xl transition-all duration-300 transform hover:-translate-y-1 h-full"
    >
      {/* Banner portion */}
      <div className="relative aspect-video w-full overflow-hidden bg-zinc-950">
        <img
          src={event.bannerImage || event.image || "https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=800"}
          alt={event.title}
          referrerPolicy="no-referrer"
          className="object-cover w-full h-full group-hover:scale-105 transition-transform duration-500 opacity-80"
        />
        
        {/* Absolute badges overlay */}
        <div className="absolute top-4 left-4 flex flex-wrap gap-2">
          {/* Category */}
          <span className={`px-2.5 py-1 text-[10px] font-bold tracking-wider uppercase bg-[#0c0c0c]/80 backdrop-blur-md rounded-lg border text-indigo-400 flex items-center gap-1 border-indigo-505/20`}>
            <Tag className="w-2.5 h-2.5" />
            {event.category}
          </span>
          {/* Setup (online/offline) */}
          <span className={`px-2.5 py-1 text-[10px] font-bold tracking-wider uppercase bg-[#0c0c0c]/80 backdrop-blur-md rounded-lg border text-amber-400 border-amber-500/20`}>
            {event.eventType || "offline"}
          </span>
        </div>

        {/* Status Badge */}
        <div className="absolute top-4 right-4">
          <span className={`px-2.5 py-1 text-[10px] font-bold tracking-wider uppercase rounded-lg border backdrop-blur-md ${statusColors[statusVal as keyof typeof statusColors] || statusColors.published}`}>
            {statusVal}
          </span>
        </div>

        {/* Price Tag Overlay bottom-right */}
        <div className="absolute bottom-3 right-4 bg-zinc-950/90 backdrop-blur-xs border border-zinc-800/80 px-2.5 py-1 rounded-lg text-xs font-mono font-bold text-emerald-400">
          {priceDisplay}
        </div>
      </div>

      {/* Content portion */}
      <div className="flex flex-col flex-grow p-6 space-y-4">
        <div className="space-y-2">
          <p className="text-[10px] font-mono font-semibold text-zinc-500 tracking-widest uppercase">
            {formattedDate}
          </p>
          <h3 className="text-lg font-bold text-zinc-100 group-hover:text-white transition-colors line-clamp-1 leading-snug">
            {event.title}
          </h3>
          <p className="text-zinc-400 text-xs line-clamp-2 leading-relaxed h-8">
            {event.description}
          </p>
        </div>

        {/* Stats Row */}
        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-zinc-800/40 text-xs font-medium text-zinc-400">
          <div className="flex items-center gap-1.5 truncate">
            <MapPin className="w-3.5 h-3.5 text-indigo-400 flex-shrink-0" />
            <span className="truncate">{event.location}</span>
          </div>
          <div className="flex items-center gap-1.5 justify-end">
            <Users className="w-3.5 h-3.5 text-indigo-400 flex-shrink-0" />
            <span>{totalAttendees}/{limitValue} {remaining === 0 ? "(Full)" : ""}</span>
          </div>
        </div>

        {/* RSVP Status Bar or Indicator */}
        {isJoined && (
          <div className="bg-emerald-500/5 border border-emerald-500/10 py-1.5 px-3 rounded-xl flex items-center justify-center gap-1.5 text-[11px] font-semibold text-emerald-400">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>RSVP Confirmed</span>
          </div>
        )}

        {/* Buttons footer */}
        <div className="flex items-center gap-2 pt-2 mt-auto">
          {/* Main Details view */}
          <Link
            id={`view-details-${eventId}`}
            to={`/event/${eventId}`}
            className="flex-grow text-center py-2.5 bg-zinc-800 hover:bg-zinc-700/80 text-zinc-200 text-xs font-semibold rounded-xl transition-all duration-150 border border-zinc-700/50 cursor-pointer"
          >
            Explore Session
          </Link>

          {/* If Owner: display Edit button */}
          {isOwner && (
            <Link
              id={`edit-event-btn-${eventId}`}
              to={`/edit-event/${eventId}`}
              className="p-2.5 bg-indigo-600/10 hover:bg-indigo-600/20 text-indigo-400 border border-indigo-500/30 rounded-xl transition-all cursor-pointer"
              title="Edit Event Configuration"
            >
              <Edit className="w-4 h-4" />
            </Link>
          )}

          {/* Quick delete selector */}
          {isOwner && onDelete && (
            <button
              id={`delete-event-btn-${eventId}`}
              onClick={(e) => {
                e.preventDefault();
                onDelete(eventId);
              }}
              className="p-2.5 bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 rounded-xl transition-all cursor-pointer"
              title="Cancel Event listing"
            >
              <Users className="w-4 h-4 hidden" /> {/* dummy icon to maintain consistent widths */}
              <span className="sr-only">Delete</span>
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
