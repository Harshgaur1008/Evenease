import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { db } from "../firebase";
import { jsPDF } from "jspdf";
import { doc, getDoc, collection, query, where, getDocs } from "firebase/firestore";
import LoadingSpinner from "../components/LoadingSpinner";
import {
  Ticket,
  Calendar,
  MapPin,
  QrCode,
  Download,
  ArrowRight,
  Sparkles,
  RefreshCw,
  Search,
  CheckCircle2,
  XCircle,
  HelpCircle,
  FileText
} from "lucide-react";

interface HydratedRegistration {
  ticketId: string;
  user: string;
  event: string;
  registrationDate: string;
  registrationStatus: "registered" | "cancelled" | "attended";
  qrCode: string;
  createdAt: string;
  eventDetails: {
    id: string;
    _id: string;
    title: string;
    description: string;
    location: string;
    category: string;
    bannerImage: string;
    startDate: string;
    endDate: string;
    ticketPrice: number;
  } | null;
  ticket: {
    ticketId: string;
    ticketStatus: "active" | "used" | "cancelled";
    issueDate: string;
  } | null;
}

export default function MyTickets() {
  const { user, token } = useAuth();
  const [registrations, setRegistrations] = useState<HydratedRegistration[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [filter, setFilter] = useState<"all" | "active" | "attended" | "cancelled">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedReg, setSelectedReg] = useState<HydratedRegistration | null>(null);

  const fetchTickets = async () => {
    if (!token) return;
    try {
      setLoading(true);
      setErrorMsg("");
      
      // 1. Fetch registrations from Express backend
      const response = await fetch("/api/registrations/my", {
        headers: {
          Authorization: `Bearer ${token}`,
          "X-User-Role": user?.role || "attendee"
        }
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || "Unable to acquire ticket database.");
      }
      let rawRegs = data.registrations || [];

      // 2. Safe Hybrid Client-Side Firestore Fallback Sync & Healer
      if (user && user.id) {
        try {
          const eventsCol = collection(db, "events");
          const q = query(eventsCol, where("attendees", "array-contains", user.id));
          const querySnap = await getDocs(q);
          const formatString = (val: any) => (val && val._id ? val._id.toString() : val ? val.toString() : "");
          const missingEvents: any[] = [];

          querySnap.forEach((docSnap) => {
            const eventId = docSnap.id;
            const hasExpressReg = rawRegs.some((reg: any) => {
              const regEventId = formatString(reg.event);
              const extraEventId = reg.eventDetails ? formatString(reg.eventDetails.id || reg.eventDetails._id) : "";
              return regEventId === eventId || extraEventId === eventId;
            });

            if (!hasExpressReg) {
              missingEvents.push({ id: eventId, ...docSnap.data() });
            }
          });

          // 3. Auto-heal: Register any missing events with Express on-the-fly!
          if (missingEvents.length > 0) {
            console.log(`Self-healing needed for ${missingEvents.length} missing registration documents in Express backend...`);
            await Promise.all(
              missingEvents.map(async (evt) => {
                try {
                  await fetch(`/api/registrations/${evt.id}`, {
                    method: "POST",
                    headers: {
                      "Content-Type": "application/json",
                      Authorization: `Bearer ${token}`,
                      "X-User-Role": user?.role || "attendee"
                    },
                    body: JSON.stringify({
                      title: evt.title,
                      description: evt.description || "",
                      location: evt.location,
                      category: evt.category || "General",
                      capacity: evt.maxAttendees || evt.capacity || 100,
                      image: evt.bannerImage || evt.image || "",
                      ticketPrice: evt.ticketPrice || 0,
                      date: evt.startDate || evt.date || new Date().toISOString(),
                      organizerId: evt.organizerId || "system"
                    })
                  });
                } catch (err) {
                  console.warn(`Self-heal reservation failed for event ${evt.id}:`, err);
                }
              })
            );

            // Re-fetch from Express after healing to ensure the newly registered items are loaded
            const refetchRes = await fetch("/api/registrations/my", {
              headers: {
                Authorization: `Bearer ${token}`,
                "X-User-Role": user?.role || "attendee"
              }
            });
            const refetchData = await refetchRes.json();
            if (refetchRes.ok) {
              rawRegs = refetchData.registrations || [];
            }
          }
        } catch (fsError) {
          console.warn("Client self-healing check bypassed due to Firestore query limits or error:", fsError);
        }
      }

      // 4. Safe Hydration
      const hydratedRegs = await Promise.all(
        rawRegs.map(async (reg: any) => {
          if (!reg.eventDetails && reg.event) {
            try {
              const eventDocRef = doc(db, "events", reg.event);
              const eventSnap = await getDoc(eventDocRef);
              if (eventSnap.exists()) {
                const eventData = eventSnap.data();
                return {
                  ...reg,
                  eventDetails: {
                    id: eventSnap.id,
                    _id: eventSnap.id,
                    title: eventData.title || "",
                    description: eventData.description || "",
                    location: eventData.location || "",
                    category: eventData.category || "General",
                    bannerImage: eventData.bannerImage || eventData.image || "",
                    startDate: eventData.startDate || eventData.date || "",
                    endDate: eventData.endDate || eventData.date || "",
                    ticketPrice: eventData.ticketPrice || 0
                  }
                };
              }
            } catch (eventErr) {
              console.warn(`Fallback Firestore hydration failed for event ${reg.event}:`, eventErr);
            }
          }
          return reg;
        })
      );

      setRegistrations(hydratedRegs);
    } catch (err: any) {
      console.error("Failed fetching registrations:", err);
      setErrorMsg(err.message || "Failed to load ticketing roster.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTickets();
  }, [token]);

  // Handle PNG Base64 Ticket Download
  const handleDownloadTicket = (reg: HydratedRegistration) => {
    try {
      const link = document.createElement("a");
      link.href = reg.qrCode;
      link.download = `eventease_ticket_${reg.ticketId}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      console.error("Downloader capture failure:", err);
    }
  };

  // Handle PDF Boarding Pass / Ticket Download
  const handleDownloadTicketPDF = (reg: HydratedRegistration) => {
    try {
      const doc = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: [100, 160] // Custom ticket pass size
      });

      const event = reg.eventDetails || { title: "Special Event", location: "Premium Lounge", startDate: "", ticketPrice: 0 };

      // Top Header band
      doc.setFillColor(31, 41, 55); // Slate Gray
      doc.rect(0, 0, 100, 32, "F");

      // App Brand Logo
      doc.setTextColor(255, 255, 255);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(14);
      doc.text("EventEase Pass", 10, 12);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(156, 163, 175);
      doc.text("OFFICIAL ACCESS VOUCHER", 10, 18);

      // Ticket ID on top right
      doc.setFillColor(79, 70, 229); // Indigo background tag
      doc.rect(58, 6, 32, 7, "F");
      
      doc.setTextColor(255, 255, 255);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.5);
      doc.text(reg.ticketId, 61, 10.5);

      // Divider line
      doc.setDrawColor(229, 231, 235);
      doc.setLineWidth(0.4);

      // Event Metadata details
      doc.setTextColor(17, 24, 39); // Slate-900
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      
      // Handle title line-wrapping beautifully
      const titleLines = doc.splitTextToSize(event.title || "Untitled Active Session", 80);
      doc.text(titleLines, 10, 42);

      // Move Y based on title wrapping
      const titleHeight = titleLines.length * 5;
      let infoY = 44 + titleHeight;

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      doc.setTextColor(107, 114, 128);
      doc.text("SCHEDULE DATE", 10, infoY);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(31, 41, 55);
      doc.text(formatDateTime(event.startDate || ""), 10, infoY + 4.5);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      doc.setTextColor(107, 114, 128);
      doc.text("LOCATION VENUE", 10, infoY + 13);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(31, 41, 55);
      const locLines = doc.splitTextToSize(event.location || "Online Broadcast", 80);
      doc.text(locLines, 10, infoY + 17.5);

      const locHeight = locLines.length * 4;
      let qrY = infoY + 22 + locHeight;

      // Pricing
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      doc.setTextColor(107, 114, 128);
      doc.text("ACCESSIBILITY RATE", 10, qrY);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(79, 70, 229);
      doc.text(event.ticketPrice > 0 ? `$${event.ticketPrice.toLocaleString()} USD` : "COMPLIMENTARY PASS", 10, qrY + 4);

      // Embed scan QR code!
      if (reg.qrCode) {
        // Draw frame
        doc.setDrawColor(209, 213, 219);
        doc.setLineWidth(0.2);
        doc.rect(30, qrY + 8, 40, 40);
        // Add QR code image
        doc.addImage(reg.qrCode, "PNG", 31, qrY + 9, 38, 38);
      }

      // Footer notice / disclaimers
      doc.setFont("helvetica", "italic");
      doc.setFontSize(7);
      doc.setTextColor(156, 163, 175);
      doc.text("Kindly present this official barcoded token at the gate terminal checks", 50, qrY + 54, { align: "center" });
      doc.text("Non-transferable | Auto-authenticated under cryptographic ledger.", 50, qrY + 57.5, { align: "center" });

      doc.save(`eventease_pass_${reg.ticketId}.pdf`);
    } catch (err) {
      console.error("PDF ticket generation failed:", err);
      alert("Failed to compile ticket admittance PDF. Downloading PNG backup instead.");
      // Failover safely to standard PNG download
      handleDownloadTicket(reg);
    }
  };

  // Helper date visualizer
  const formatDateTime = (dateStr: string) => {
    if (!dateStr) return "TBD";
    try {
      return new Date(dateStr).toLocaleDateString("en-US", {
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

  // Status badges helper mapping
  const getStatusBadge = (status: "registered" | "cancelled" | "attended" | "used") => {
    const maps = {
      registered: {
        bg: "bg-indigo-500/15 border-indigo-500/25 text-indigo-400",
        label: "Confirmed Ticket"
      },
      active: {
        bg: "bg-indigo-500/15 border-indigo-500/25 text-indigo-400",
        label: "Confirmed Ticket"
      },
      attended: {
        bg: "bg-emerald-500/15 border-emerald-500/25 text-emerald-400",
        label: "Checked In"
      },
      used: {
        bg: "bg-emerald-500/15 border-emerald-500/25 text-emerald-400",
        label: "Checked In"
      },
      cancelled: {
        bg: "bg-rose-500/15 border-rose-500/25 text-rose-400",
        label: "Cancelled"
      }
    };
    const mapped = maps[status as keyof typeof maps] || {
      bg: "bg-zinc-500/10 border-zinc-500/20 text-zinc-400",
      label: "Unknown"
    };
    return (
      <span className={`inline-flex items-center px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider rounded-lg border ${mapped.bg}`}>
        {mapped.label}
      </span>
    );
  };

  if (loading) {
    return (
      <div id="tickets-loading-screen" className="min-h-screen bg-[#050505] text-zinc-100 flex items-center justify-center">
        <LoadingSpinner message="Retrieving secure entry tokens..." />
      </div>
    );
  }

  // Filter list
  const filteredList = registrations.filter((reg) => {
    // A. Filter select status
    const status = reg.registrationStatus;
    if (filter === "active" && status !== "registered") return false;
    if (filter === "attended" && status !== "attended") return false;
    if (filter === "cancelled" && status !== "cancelled") return false;

    // B. Query matching
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      const title = reg.eventDetails?.title?.toLowerCase() || "";
      const loc = reg.eventDetails?.location?.toLowerCase() || "";
      const tId = reg.ticketId?.toLowerCase() || "";
      return title.includes(query) || loc.includes(query) || tId.includes(query);
    }

    return true;
  });

  return (
    <div id="my-tickets-board" className="min-h-screen bg-[#050505] text-zinc-100 py-12 px-4 sm:px-6 lg:px-8 font-sans">
      <div className="max-w-6xl mx-auto space-y-8">
        
        {/* Header Block with quick stats summary */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between pb-6 border-b border-zinc-850 gap-4">
          <div className="space-y-1.5">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white flex items-center gap-2">
              <Ticket className="w-8 h-8 text-indigo-400" />
              <span>Virtual Ticket Wallet</span>
            </h1>
            <p className="text-sm font-medium text-zinc-400 max-w-2xl">
              Show QR passes for express hosting scanning, cancel seat RSVPs, or download entry vectors.
            </p>
          </div>
          <button
            onClick={fetchTickets}
            className="self-start md:self-center px-4 py-2 bg-zinc-900 hover:bg-zinc-850 border border-zinc-800 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 text-zinc-400" />
            <span>Resync Wallet</span>
          </button>
        </div>

        {/* Dynamic Personal Attendance Statistics Dashboard widgets */}
        <div id="attendee-stats-widgets" className="grid grid-cols-1 sm:grid-cols-3 gap-6">
          <div className="bg-zinc-900/80 border border-zinc-850 p-6 rounded-2xl relative overflow-hidden">
            <span className="text-[10px] font-mono font-bold text-zinc-500 uppercase tracking-widest block">Total Registered Events</span>
            <h3 className="text-2.5xl sm:text-3xl font-extrabold text-white mt-2 font-mono">
              {registrations.filter(r => r.registrationStatus !== "cancelled").length}
            </h3>
            <p className="text-[10px] text-zinc-450 mt-1.5">Active non-withdrawn seat claims</p>
          </div>

          <div className="bg-zinc-900/80 border border-zinc-850 p-6 rounded-2xl relative overflow-hidden">
            <span className="text-[10px] font-mono font-bold text-zinc-500 uppercase tracking-widest block">Total Attended Events</span>
            <h3 className="text-2.5xl sm:text-3xl font-extrabold text-emerald-400 mt-2 font-mono">
              {registrations.filter(r => r.registrationStatus === "attended").length}
            </h3>
            <p className="text-[10px] text-emerald-505 mt-1.5 font-medium">Scanned and checked at event physical gates</p>
          </div>

          <div className="bg-zinc-900/80 border border-zinc-855 p-6 rounded-2xl relative overflow-hidden">
            <span className="text-[10px] font-mono font-bold text-zinc-505 uppercase tracking-widest block">Attendance Percentage</span>
            <h3 className="text-2.5xl sm:text-3xl font-extrabold text-indigo-400 mt-2 font-mono">
              {registrations.filter(r => r.registrationStatus !== "cancelled").length > 0
                ? Math.round((registrations.filter(r => r.registrationStatus === "attended").length / registrations.filter(r => r.registrationStatus !== "cancelled").length) * 100)
                : 0}%
            </h3>
            <p className="text-[10px] text-indigo-505 mt-1.5">Ratio of attended vs registered events</p>
          </div>
        </div>

        {errorMsg && (
          <div className="p-4 bg-red-500/10 border border-red-500/20 text-red-400 rounded-2xl text-sm font-medium">
            {errorMsg}
          </div>
        )}

        {/* Filter Toolbar */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-center bg-zinc-900/60 p-4 border border-zinc-850/80 rounded-2xl">
          {/* Status Tags Tabs */}
          <div className="md:col-span-3 flex flex-wrap gap-1.5">
            {(["all", "active", "attended", "cancelled"] as const).map((tab) => {
              const labelMap = {
                all: "All Claims",
                active: "Upcoming Registered Events",
                attended: "Past Attended & History",
                cancelled: "Withdrawn RSVPs"
              };
              return (
                <button
                  key={tab}
                  onClick={() => setFilter(tab)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                    filter === tab
                      ? "bg-indigo-600 text-white shadow-md"
                      : "bg-zinc-850 text-zinc-400 hover:text-zinc-205"
                  }`}
                >
                  {labelMap[tab]}
                </button>
              );
            })}
          </div>

          {/* Text Filter search bar */}
          <div className="relative">
            <Search className="absolute left-3 top-3 w-4 h-4 text-zinc-500" />
            <input
              type="text"
              placeholder="Search by event, ticket ID..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-xs bg-zinc-950 border border-zinc-800 rounded-xl outline-hidden focus:border-indigo-500 placeholder-zinc-650 text-white transition-colors"
            />
          </div>
        </div>

        {/* Grid layout panel */}
        {filteredList.length === 0 ? (
          <div className="text-center py-16 bg-zinc-900/25 border border-dashed border-zinc-800 rounded-3xl space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-zinc-900 border border-zinc-800/80 flex items-center justify-center text-zinc-550 mx-auto">
              <QrCode className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h3 className="text-md font-bold text-zinc-300">No Tickets Loaded</h3>
              <p className="text-xs text-zinc-500 max-w-sm mx-auto font-medium">
                We couldn't locate any active registrations match this filter. Explore events to register seats!
              </p>
            </div>
            <Link
              to="/events"
              className="inline-block px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs rounded-xl transition-all"
            >
              Browse Event Board
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {filteredList.map((reg, idx) => {
              const event = reg.eventDetails;
              if (!event) return null;

              return (
                <div
                  key={reg.id || reg._id || `${reg.ticketId}-${idx}`}
                  className="bg-zinc-900 border border-zinc-800/80 rounded-3xl overflow-hidden shadow-xl hover:border-zinc-750 transition-all flex flex-col sm:flex-row"
                >
                  {/* Left Side: Art Banner */}
                  <div className="relative w-full sm:w-1/3 aspect-video sm:aspect-auto sm:min-h-full bg-zinc-950 flex-shrink-0">
                    <img
                      src={event.bannerImage || "https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=500"}
                      alt={event.title}
                      referrerPolicy="no-referrer"
                      className="object-cover w-full h-full opacity-80"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t sm:bg-gradient-to-r from-zinc-950/20 to-zinc-900"></div>
                  </div>

                  {/* Right Side: Informational slip */}
                  <div className="p-6 flex-grow flex flex-col justify-between space-y-4">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-mono font-extrabold text-indigo-400 bg-indigo-500/5 px-2.5 py-1 rounded-lg border border-indigo-500/10">
                          {reg.ticketId}
                        </span>
                        {getStatusBadge(reg.registrationStatus)}
                      </div>

                      <h3 className="text-sm font-extrabold text-white tracking-tight leading-snug line-clamp-2">
                        {event.title}
                      </h3>

                      <div className="space-y-1.5 pt-1">
                        <div className="flex items-center gap-1.5 text-zinc-400">
                          <Calendar className="w-3.5 h-3.5 text-indigo-400" />
                          <span className="text-[11px] font-medium truncate">{formatDateTime(event.startDate)}</span>
                        </div>
                        <div className="flex items-center gap-1.5 text-zinc-400">
                          <MapPin className="w-3.5 h-3.5 text-zinc-500" />
                          <span className="text-[11px] font-medium truncate">
                            {event.location}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex gap-2 pt-3 border-t border-zinc-800/50">
                      <button
                        onClick={() => setSelectedReg(reg)}
                        className="flex-grow py-2 bg-zinc-800 hover:bg-zinc-750 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <QrCode className="w-3.5 h-3.5 text-indigo-400 animate-pulse" />
                        <span>Show QR Pass</span>
                      </button>
                      <button
                        onClick={() => handleDownloadTicketPDF(reg)}
                        className="px-3 py-2 bg-zinc-950 border border-zinc-800 hover:bg-zinc-850 rounded-xl flex items-center justify-center transition-colors cursor-pointer"
                        title="Download official PDF Entry Ticket"
                      >
                        <FileText className="w-3.5 h-3.5 text-indigo-400" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Dynamic Pass Modal Overlay */}
        {selectedReg && (
          <div
            id="ticket-details-modal"
            className="fixed inset-0 bg-[#020202]/90 backdrop-blur-md z-50 flex items-center justify-center p-4"
            onClick={() => setSelectedReg(null)}
          >
            {/* Ticket Slip Container */}
            <div
              className="bg-zinc-900 border border-zinc-850 max-w-sm w-full rounded-3xl overflow-hidden shadow-2xl relative animate-in fade-in zoom-in duration-200"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Card top banner background */}
              <div className="h-1 bg-gradient-to-r from-teal-500 via-indigo-650 to-pink-500"></div>

              {/* Close corner Button */}
              <button
                onClick={() => setSelectedReg(null)}
                className="absolute top-4 right-4 w-7 h-7 bg-black/45 border border-white/5 rounded-full flex items-center justify-center text-zinc-400 hover:text-white hover:bg-black/60 transition-colors cursor-pointer"
              >
                ✕
              </button>

              {/* Ticket Body details */}
              <div className="p-6 space-y-6">
                {/* Event identity snippet */}
                <div className="text-center space-y-1">
                  <span className="text-[9px] font-mono font-extrabold text-indigo-400 uppercase tracking-widest block">
                    Admittance Voucher
                  </span>
                  <h2 className="text-md font-extrabold text-white leading-snug tracking-tight">
                    {selectedReg.eventDetails?.title}
                  </h2>
                </div>

                {/* VISUAL QR CODE BLOCK STYLED LIKE A SCAN FRAME */}
                <div className="relative max-w-[180px] aspect-square mx-auto bg-white p-3 rounded-2xl shadow-inner border border-zinc-800">
                  <img
                    src={selectedReg.qrCode}
                    alt={`pass_qr_${selectedReg.ticketId}`}
                    className="w-full h-full select-none"
                  />
                  {/* Digital glowing scan laser overlay */}
                  <div className="absolute left-0 right-0 top-0 h-0.5 bg-red-400/70 shadow-lg shadow-red-500 animate-[bounce_3s_infinite] pointer-events-none"></div>
                </div>

                {/* Ticket and Event fields */}
                <div className="p-4 bg-zinc-950/80 rounded-2xl border border-zinc-850 space-y-3.5">
                  <div className="grid grid-cols-2 gap-3 pb-3 border-b border-zinc-850">
                    <div>
                      <h4 className="text-[9px] font-mono text-zinc-500 uppercase tracking-widest">Ticket ID</h4>
                      <p className="text-xs font-mono font-bold text-white mt-0.5">{selectedReg.ticketId}</p>
                    </div>
                    <div>
                      <h4 className="text-[9px] font-mono text-zinc-500 uppercase tracking-widest">Status</h4>
                      <p className="text-xs mt-0.5 font-bold">
                        {selectedReg.registrationStatus === "registered" && (
                          <span className="text-indigo-400">Unused Pass</span>
                        )}
                        {selectedReg.registrationStatus === "attended" && (
                          <span className="text-emerald-400 font-extrabold">Checked In</span>
                        )}
                        {selectedReg.registrationStatus === "cancelled" && (
                          <span className="text-rose-400">Cancelled</span>
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-1.5 text-xs text-zinc-300">
                    <div className="flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-indigo-400" />
                      <span>{formatDateTime(selectedReg.eventDetails?.startDate || "")}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-zinc-500" />
                      <span className="truncate">{selectedReg.eventDetails?.location}</span>
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex flex-col gap-2 w-full pt-1">
                  <div className="flex gap-2 w-full">
                    <button
                      onClick={() => handleDownloadTicketPDF(selectedReg)}
                      className="flex-grow py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5 text-indigo-200" />
                      <span>Print PDF Pass</span>
                    </button>
                    <button
                      onClick={() => handleDownloadTicket(selectedReg)}
                      className="py-2.5 px-3 bg-zinc-950 hover:bg-zinc-850 border border-zinc-805 text-zinc-300 text-xs font-bold rounded-xl flex items-center justify-center gap-1 transition-all cursor-pointer"
                      title="Download PNG QR payload"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>PNG</span>
                    </button>
                  </div>
                  <button
                    onClick={() => setSelectedReg(null)}
                    className="w-full py-2 bg-zinc-800 hover:bg-zinc-750 text-zinc-300 text-xs font-bold rounded-xl transition-all cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
