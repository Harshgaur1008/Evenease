import React, { useState, useEffect } from "react";
import { useAuth } from "../context/AuthContext";
import { Sparkles, HelpCircle, Save, ArrowLeft } from "lucide-react";
import { Event } from "../types";

interface EventFormProps {
  initialData?: Partial<Event>;
  onSubmit: (data: Omit<Event, "attendees" | "organizerId">) => void;
  loading: boolean;
  buttonText?: string;
}

export default function EventForm({ initialData = {}, onSubmit, loading, buttonText = "Save Event listing" }: EventFormProps) {
  const [title, setTitle] = useState(initialData.title || "");
  const [description, setDescription] = useState(initialData.description || "");
  const [category, setCategory] = useState(initialData.category || "Tech");
  const [location, setLocation] = useState(initialData.location || "");
  const [eventType, setEventType] = useState<"online" | "offline">(initialData.eventType || "offline");
  const [startDate, setStartDate] = useState(initialData.startDate || "");
  const [endDate, setEndDate] = useState(initialData.endDate || "");
  const [maxAttendees, setMaxAttendees] = useState(String(initialData.maxAttendees ?? initialData.capacity ?? 100));
  const [ticketPrice, setTicketPrice] = useState(String(initialData.ticketPrice ?? 0));
  const [bannerImage, setBannerImage] = useState(initialData.bannerImage || initialData.image || "");
  const [status, setStatus] = useState<"draft" | "published" | "completed" | "cancelled">(initialData.status || "published");
  
  const [errorLocal, setErrorLocal] = useState("");

  // Sync state if initialData resolves after mount (useful for EditEvent async fetches)
  useEffect(() => {
    if (initialData.title !== undefined) setTitle(initialData.title);
    if (initialData.description !== undefined) setDescription(initialData.description);
    if (initialData.category !== undefined) setCategory(initialData.category);
    if (initialData.location !== undefined) setLocation(initialData.location);
    if (initialData.eventType !== undefined) setEventType(initialData.eventType);
    if (initialData.startDate !== undefined) setStartDate(initialData.startDate);
    if (initialData.endDate !== undefined) setEndDate(initialData.endDate);
    if (initialData.maxAttendees !== undefined) setMaxAttendees(String(initialData.maxAttendees));
    else if (initialData.capacity !== undefined) setMaxAttendees(String(initialData.capacity));
    if (initialData.ticketPrice !== undefined) setTicketPrice(String(initialData.ticketPrice));
    if (initialData.bannerImage !== undefined) setBannerImage(initialData.bannerImage);
    else if (initialData.image !== undefined) setBannerImage(initialData.image);
    if (initialData.status !== undefined) setStatus(initialData.status);
  }, [initialData]);

  // Handle Form Submission
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorLocal("");

    if (!title.trim()) {
      setErrorLocal("A descriptive Event Title is required.");
      return;
    }
    if (!description.trim()) {
      setErrorLocal("Please provide some comprehensive instructions or description outlines.");
      return;
    }
    if (!location.trim()) {
      setErrorLocal("Please fill in a valid location (or digital link / URL for online setups).");
      return;
    }
    if (!startDate) {
      setErrorLocal("Enter a start schedule date & time.");
      return;
    }
    if (!endDate) {
      setErrorLocal("Enter a concluding schedule date & time.");
      return;
    }

    const startMs = new Date(startDate).getTime();
    const endMs = new Date(endDate).getTime();
    if (endMs < startMs) {
      setErrorLocal("The ending slot cannot conclude prior to the starting checkpoint.");
      return;
    }

    const attendeesLimit = parseInt(maxAttendees, 10);
    if (isNaN(attendeesLimit) || attendeesLimit <= 0) {
      setErrorLocal("Please provide a valid threshold above zero for maximum attendees.");
      return;
    }

    const priceVal = parseFloat(ticketPrice);
    if (isNaN(priceVal) || priceVal < 0) {
      setErrorLocal("The ticket cost index must be zero or a positive rate.");
      return;
    }

    // Default fallbacks for image based on category if empty URL is specified
    const categoryImgMap: Record<string, string> = {
      Tech: "https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=1200",
      Environment: "https://images.unsplash.com/photo-1500485035595-cbe6f645feb1?w=1200",
      Design: "https://images.unsplash.com/photo-1513542789411-b6a5d4f31634?w=1200",
      Business: "https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=1200",
      Music: "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=1200",
      Health: "https://images.unsplash.com/photo-1506126613408-eca07ce68773?w=1200",
      General: "https://images.unsplash.com/photo-1511578314322-379afb476865?w=1200"
    };

    const imgSelected = bannerImage.trim() || categoryImgMap[category] || categoryImgMap.General;

    onSubmit({
      title: title.trim(),
      description: description.trim(),
      category,
      location: location.trim(),
      eventType,
      startDate,
      endDate,
      maxAttendees: attendeesLimit,
      ticketPrice: priceVal,
      bannerImage: imgSelected,
      status,
      // Older properties matching legacy schema
      date: startDate,
      capacity: attendeesLimit,
      image: imgSelected
    });
  };

  return (
    <form id="event-scheduling-form" onSubmit={handleSubmit} className="space-y-6">
      {errorLocal && (
        <div id="form-error-panel" className="p-4 bg-red-500/10 border border-red-500/20 text-red-400 rounded-2xl flex items-center gap-2 text-sm">
          <svg className="w-5 h-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
          <span className="font-medium">{errorLocal}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Left column info */}
        <div className="space-y-6">
          {/* Title */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-zinc-400 uppercase tracking-widest block">Event Title <span className="text-indigo-505 font-bold">*</span></label>
            <input
              id="form-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Next-Gen Web Assembly Summit"
              className="w-full px-4 py-3 bg-zinc-950 border border-zinc-850 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 rounded-xl text-zinc-100 placeholder-zinc-650 text-sm tracking-wide transition-all outline-hidden"
            />
          </div>

          {/* Category */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-zinc-400 uppercase tracking-widest block">Category</label>
            <select
              id="form-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-4 py-3 bg-zinc-950 border border-zinc-850 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 rounded-xl text-zinc-100 text-sm tracking-wide transition-all outline-hidden cursor-pointer"
            >
              <option value="Tech">Tech & Innovation</option>
              <option value="Environment">Eco & Environment</option>
              <option value="Design">Art & Design</option>
              <option value="Business">Startup & Business</option>
              <option value="Music">Music & Performance</option>
              <option value="Health">Wellness & Health</option>
              <option value="General">General / Other</option>
            </select>
          </div>

          {/* Event Type (Setup) */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-zinc-400 uppercase tracking-widest block font-sans">Event Setup</label>
            <div className="grid grid-cols-2 gap-3 bg-zinc-950 p-1.5 border border-zinc-850 rounded-xl">
              <button
                id="form-btn-offline"
                type="button"
                onClick={() => setEventType("offline")}
                className={`py-2 px-3 text-xs font-bold rounded-lg uppercase tracking-wider transition-all cursor-pointer ${
                  eventType === "offline"
                    ? "bg-zinc-850 text-indigo-400 border border-zinc-750"
                    : "text-zinc-500 hover:text-zinc-400 font-medium"
                }`}
              >
                Offline / Physical
              </button>
              <button
                id="form-btn-online"
                type="button"
                onClick={() => setEventType("online")}
                className={`py-2 px-3 text-xs font-bold rounded-lg uppercase tracking-wider transition-all cursor-pointer ${
                  eventType === "online"
                    ? "bg-zinc-850 text-indigo-400 border border-zinc-750"
                    : "text-zinc-500 hover:text-zinc-400 font-medium"
                }`}
              >
                Digital / Online
              </button>
            </div>
          </div>

          {/* Location details */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-zinc-400 uppercase tracking-widest block">
              {eventType === "online" ? "Online Stream / Meeting URL *" : "Physical Venue Location *"}
            </label>
            <input
              id="form-location"
              type="text"
              required
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder={eventType === "online" ? "e.g. https://meet.google.com/abc-xyz" : "e.g. Yerba Buena Gardens, SF"}
              className="w-full px-4 py-3 bg-zinc-950 border border-zinc-850 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 rounded-xl text-zinc-100 placeholder-zinc-650 text-sm tracking-wide transition-all outline-hidden"
            />
          </div>

          {/* Banner URL */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-zinc-400 uppercase tracking-widest block">Banner Image URL</label>
            <input
              id="form-banner"
              type="url"
              value={bannerImage}
              onChange={(e) => setBannerImage(e.target.value)}
              placeholder="e.g. https://images.unsplash.com/photo-..."
              className="w-full px-4 py-3 bg-zinc-950 border border-zinc-855 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 rounded-xl text-zinc-100 placeholder-zinc-650 text-sm tracking-wide transition-all outline-hidden"
            />
            <p className="text-[11px] font-mono text-zinc-500">Leave blank to assign a themed category layout default banner.</p>
          </div>
        </div>

        {/* Right column info */}
        <div className="space-y-6">
          {/* Start Date */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-zinc-400 uppercase tracking-widest block">Start Date & Time *</label>
            <input
              id="form-start-date"
              type="datetime-local"
              required
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full px-4 py-3 bg-zinc-950 border border-zinc-850 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 rounded-xl text-zinc-100 text-sm tracking-wide transition-all outline-hidden"
            />
          </div>

          {/* End Date */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-zinc-400 uppercase tracking-widest block">End Date & Time *</label>
            <input
              id="form-end-date"
              type="datetime-local"
              required
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full px-4 py-3 bg-zinc-950 border border-zinc-850 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 rounded-xl text-zinc-100 text-sm tracking-wide transition-all outline-hidden"
            />
          </div>

          {/* Max Attendees */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-zinc-400 uppercase tracking-widest block">Attendee Limit threshold</label>
            <input
              id="form-max-attendees"
              type="number"
              min="1"
              value={maxAttendees}
              onChange={(e) => setMaxAttendees(e.target.value)}
              placeholder="100"
              className="w-full px-4 py-3 bg-zinc-950 border border-zinc-850 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 rounded-xl text-zinc-100 placeholder-zinc-650 text-sm tracking-wide transition-all outline-hidden"
            />
          </div>

          {/* Ticket Price */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-zinc-400 uppercase tracking-widest block">Ticket Pricing Rate ($)</label>
            <input
              id="form-ticket-price"
              type="number"
              min="0"
              step="any"
              value={ticketPrice}
              onChange={(e) => setTicketPrice(e.target.value)}
              placeholder="0 (Free)"
              className="w-full px-4 py-3 bg-zinc-950 border border-zinc-850 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 rounded-xl text-zinc-100 placeholder-zinc-650 text-sm tracking-wide transition-all outline-hidden"
            />
          </div>

          {/* Event Status Selector */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-zinc-400 uppercase tracking-widest block">Listing Status State</label>
            <select
              id="form-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as any)}
              className="w-full px-4 py-3 bg-zinc-950 border border-zinc-850 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 rounded-xl text-zinc-100 text-sm tracking-wide transition-all outline-hidden cursor-pointer"
            >
              <option value="draft">Draft Listing</option>
              <option value="published">Published Discoverable</option>
              <option value="completed">Completed Session</option>
              <option value="cancelled">Cancelled/Suspended Session</option>
            </select>
          </div>
        </div>
      </div>

      {/* Description */}
      <div className="space-y-1.5">
        <label className="text-xs font-semibold text-zinc-400 uppercase tracking-widest block animate-pulse">Session Info Description *</label>
        <textarea
          id="form-description"
          rows={5}
          required
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Briefly state objectives, schedule overview, guest speaker blocks..."
          className="w-full px-4 py-3 bg-zinc-950 border border-zinc-855 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 rounded-xl text-zinc-100 placeholder-zinc-650 text-sm tracking-wide transition-all outline-hidden resize-y"
        />
      </div>

      {/* Primary Submit actions */}
      <div className="pt-4 border-t border-zinc-850 flex items-center gap-3">
        <button
          id="form-submit-btn"
          type="submit"
          disabled={loading}
          className="px-6 py-3.5 bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-600/50 text-white font-semibold text-sm rounded-xl cursor-pointer hover:shadow-xl hover:shadow-indigo-600/10 active:scale-95 duration-150 transition-all flex items-center gap-2"
        >
          {loading ? (
            <span className="flex items-center gap-2">
              <svg className="animate-spin h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
              </svg>
              Processing...
            </span>
          ) : (
            <>
              <Save className="w-4 h-4" />
              <span>{buttonText}</span>
            </>
          )}
        </button>
      </div>
    </form>
  );
}
