import React, { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { Html5Qrcode } from "html5-qrcode";
import { doc, getDoc } from "firebase/firestore";
import { db } from "../firebase";
import LoadingSpinner from "../components/LoadingSpinner";
import {
  Users,
  CheckCircle,
  Clock,
  UserCheck,
  Search,
  Scan,
  ArrowLeft,
  AlertCircle,
  ExternalLink,
  ChevronRight,
  ShieldAlert,
  Send
} from "lucide-react";

interface AttendeeProfile {
  name: string;
  email: string;
}

interface RosterItem {
  ticketId: string;
  user: string;
  event: string;
  registrationDate: string;
  registrationStatus: "registered" | "cancelled" | "attended";
  qrCode: string;
  createdAt: string;
  checkInTime?: string;
  attendee: AttendeeProfile;
}

interface EventSummary {
  title: string;
  attendeesEnrolled: number;
  maxCapacity: number;
}

export default function EventRegistrations() {
  const { eventId } = useParams<{ eventId: string }>();
  const { token, user } = useAuth();

  const [roster, setRoster] = useState<RosterItem[]>([]);
  const [summary, setSummary] = useState<EventSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [scanInput, setScanInput] = useState("");
  const [scanLoading, setScanLoading] = useState(false);

  const [scannerActive, setScannerActive] = useState(false);
  const [html5QrCode, setHtml5QrCode] = useState<Html5Qrcode | null>(null);

  const fetchRoster = async () => {
    if (!eventId || !token) return;
    try {
      setLoading(true);
      setErrorMsg("");

      // Proactively pull the event from Firestore and sync it to the Express backend on-the-fly!
      try {
        const eventDocRef = doc(db, "events", eventId);
        const eventSnap = await getDoc(eventDocRef);
        if (eventSnap.exists()) {
          const evt = eventSnap.data();
          await fetch(`/api/events/${eventId}/sync`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`
            },
            body: JSON.stringify({
              title: evt.title,
              description: evt.description || "",
              location: evt.location,
              category: evt.category || "General",
              capacity: evt.maxAttendees || evt.capacity || 100,
              image: evt.bannerImage || evt.image || "",
              date: evt.startDate || evt.date || new Date().toISOString(),
              organizerId: evt.organizerId || "system",
              attendees: evt.attendees || []
            })
          });
        }
      } catch (syncErr) {
        console.warn("Dynamic event sync before roster pull bypassed or errored:", syncErr);
      }

      const response = await fetch(`/api/registrations/event/${eventId}`, {
        headers: {
          Authorization: `Bearer ${token}`,
          "X-User-Role": user?.role || "organizer"
        }
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || "Failed to load event registrations.");
      }
      setRoster(data.registrations || []);
      setSummary(data.eventSummary || null);
    } catch (err: any) {
      console.error("Failed loading event registration roster:", err);
      setErrorMsg(err.message || "Could not retrieve registrant rosters from directory.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRoster();
  }, [eventId, token, user]);

  // Handle Scan Ticket Check-In API route
  const handleCheckIn = async (tktId: string) => {
    if (!tktId || !token) return;
    try {
      setScanLoading(true);
      setErrorMsg("");
      setSuccessMsg("");

      // 1. Safe URL decoding
      let normalizedTktId = tktId.trim();
      try {
        normalizedTktId = decodeURIComponent(normalizedTktId).trim();
      } catch (e) {
        // ignore decoding error
      }

      // 2. Extract ticketId from nested JSON if applicable
      if (normalizedTktId.startsWith("{") && normalizedTktId.endsWith("}")) {
        try {
          const parsed = JSON.parse(normalizedTktId);
          const foundKey = Object.keys(parsed).find(k => k.toLowerCase() === "ticketid");
          if (foundKey && parsed[foundKey]) {
            normalizedTktId = String(parsed[foundKey]).trim();
          }
        } catch (e) {
          console.warn("Could not parse scanned QR payload as JSON:", e);
        }
      }

      // 3. Strip outer quotes (single, double)
      while ((normalizedTktId.startsWith('"') && normalizedTktId.endsWith('"')) ||
             (normalizedTktId.startsWith("'") && normalizedTktId.endsWith("'"))) {
        normalizedTktId = normalizedTktId.slice(1, -1).trim();
      }

      // 4. Extract standard TKT-XXXX pattern with regex
      const match = normalizedTktId.match(/TKT-[A-Z0-9]+/i);
      if (match) {
        normalizedTktId = match[0];
      }

      const finalTktId = normalizedTktId.toUpperCase();

      const response = await fetch(`/api/checkin/${finalTktId}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
          "X-User-Role": user?.role || "organizer"
        },
        body: JSON.stringify({ rawPayload: tktId })
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Check-in failed. Please verify credentials.");
      }

      setSuccessMsg(`Checked in successfully: ${finalTktId}!`);
      // Zero out scan inputs
      setScanInput("");
      
      // Instantly refresh list so numbers reflect checked-in status
      await fetchRoster();
    } catch (err: any) {
      console.error("Check-in scan error:", err);
      setErrorMsg(err.message || "Failed to finalize guest entry.");
    } finally {
      setScanLoading(false);
    }
  };

  const startScanner = async () => {
    try {
      setScannerActive(true);
      setErrorMsg("");
      setSuccessMsg("");
      
      setTimeout(async () => {
        try {
          const qrCodeScanner = new Html5Qrcode("qr-reader");
          setHtml5QrCode(qrCodeScanner);

          await qrCodeScanner.start(
            { facingMode: "environment" },
            {
              fps: 10,
              qrbox: (width, height) => {
                const size = Math.min(width, height) * 0.7;
                return { width: size, height: size };
              }
            },
            async (decodedText) => {
              setScanInput(decodedText);
              await handleCheckIn(decodedText);
              try {
                await qrCodeScanner.stop();
                setScannerActive(false);
              } catch (stopErr) {
                console.warn("Error stopping scanner stream:", stopErr);
              }
            },
            (errorMessage) => {
              // Ignore standard frame scan matching noise
            }
          );
        } catch (initErr: any) {
          console.error("Failed creating scanner instance:", initErr);
          setErrorMsg("Camera initialization took too long or was rejected. Make sure permission is allowed.");
          setScannerActive(false);
        }
      }, 300);
    } catch (err: any) {
      console.error("Camera startup failure:", err);
      setErrorMsg("Camera access denied or device has no camera stream.");
      setScannerActive(false);
    }
  };

  const stopScanner = async () => {
    if (html5QrCode && html5QrCode.isScanning) {
      try {
        await html5QrCode.stop();
      } catch (err) {
        console.error("Error stopping scanner stream:", err);
      }
    }
    setScannerActive(false);
    setHtml5QrCode(null);
  };

  useEffect(() => {
    return () => {
      if (html5QrCode && html5QrCode.isScanning) {
        html5QrCode.stop().catch(err => console.error("Unmount cleanup failed:", err));
      }
    };
  }, [html5QrCode]);

  // Stats calculation
  const totalRegistered = roster.length;
  const checkedInCount = roster.filter(r => r.registrationStatus === "attended").length;
  const pendingCount = totalRegistered - checkedInCount;

  // Render list filtering
  const filteredRoster = roster.filter((item) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    const guestName = item.attendee?.name?.toLowerCase() || "";
    const guestEmail = item.attendee?.email?.toLowerCase() || "";
    const ticketId = item.ticketId?.toLowerCase() || "";
    return guestName.includes(q) || guestEmail.includes(q) || ticketId.includes(q);
  });

  if (loading) {
    return (
      <div id="roster-loading-screen" className="min-h-screen bg-[#050505] text-zinc-100 flex items-center justify-center">
        <LoadingSpinner message="Locking roster index metrics..." />
      </div>
    );
  }

  return (
    <div id="organizer-roster-view" className="min-h-screen bg-[#050505] text-zinc-100 py-12 px-4 sm:px-6 lg:px-8 font-sans">
      <div className="max-w-6xl mx-auto space-y-8">
        
        {/* Navigation row */}
        <div className="flex items-center">
          <Link
            id="roster-back-dashboard"
            to="/my-events"
            className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400 hover:text-white transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>My Listings</span>
          </Link>
        </div>

        {/* Title Blocks */}
        <div className="space-y-2 pb-6 border-b border-zinc-850">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white leading-none">
            {summary?.title || "Event Attendee Registry"}
          </h1>
          <p className="text-sm text-zinc-400 max-w-2xl font-medium">
            Manage registrations in real-time. Scan barcodes, track check-ins, and inspect attendee credentials.
          </p>
        </div>

        {/* Alerts section */}
        {(errorMsg || successMsg) && (
          <div className="space-y-3">
            {errorMsg && (
              <div id="roster-error-panel" className="p-4 bg-red-500/10 border border-red-500/20 text-red-400 rounded-2xl flex items-center gap-2.5 text-sm font-medium">
                <AlertCircle className="w-5 h-5 flex-shrink-0 text-red-400" />
                <span>{errorMsg}</span>
              </div>
            )}
            {successMsg && (
              <div id="roster-success-panel" className="p-4 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded-2xl flex items-center gap-2.5 text-sm font-medium">
                <CheckCircle className="w-5 h-5 flex-shrink-0 text-emerald-400" />
                <span>{successMsg}</span>
              </div>
            )}
          </div>
        )}

        {/* Real-time statistics counters row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
          <div className="bg-zinc-900 border border-zinc-800 p-5 rounded-2xl flex items-center justify-between shadow-md">
            <div>
              <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500">Total Enrolled</p>
              <h3 className="text-2xl font-bold tracking-tight text-white mt-1">{totalRegistered} guests</h3>
            </div>
            <div className="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/10 flex items-center justify-center text-indigo-400">
              <Users className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-zinc-900 border border-zinc-800 p-5 rounded-2xl flex items-center justify-between shadow-md">
            <div>
              <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500">Checked In</p>
              <h3 className="text-2xl font-bold tracking-tight text-emerald-400 mt-1">{checkedInCount} entries</h3>
            </div>
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/10 flex items-center justify-center text-emerald-400">
              <UserCheck className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-zinc-900 border border-zinc-800 p-5 rounded-2xl flex items-center justify-between shadow-md">
            <div>
              <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500">Pending Attendance</p>
              <h3 className="text-2xl font-bold tracking-tight text-amber-500 mt-1">{pendingCount} remaining</h3>
            </div>
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/10 flex items-center justify-center text-amber-500">
              <Clock className="w-5 h-5" />
            </div>
          </div>
        </div>

        {/* Scan Barcode checkin and Filter panel */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
          {/* Virtual manual Terminal Scanner Input */}
          <div className="bg-zinc-900 border border-zinc-800/80 p-5 rounded-2xl space-y-4">
            <h2 className="text-sm font-bold text-zinc-300 uppercase tracking-widest flex items-center gap-2">
              <Scan className="w-4 h-4 text-indigo-400 animate-pulse" />
              <span>Gate Entrance Terminal</span>
            </h2>

            {/* Webcam QR Scanner Stream */}
            {scannerActive ? (
              <div className="space-y-4 p-3.5 bg-zinc-950 border border-zinc-850 rounded-xl animate-in fade-in zoom-in duration-200">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-emerald-400 flex items-center gap-1.5 font-mono uppercase tracking-wider">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                    Terminal Camera Active
                  </span>
                  <button
                    type="button"
                    onClick={stopScanner}
                    className="px-2.5 py-1 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 hover:text-white font-mono text-[9px] rounded-md transition-colors uppercase cursor-pointer"
                  >
                    Close Stream
                  </button>
                </div>

                <div className="relative aspect-square max-w-[200px] mx-auto rounded-xl overflow-hidden border border-zinc-800 bg-black">
                  <div id="qr-reader" className="w-full h-full"></div>
                  
                  {/* Glowing aiming reticle */}
                  <div className="absolute inset-0 border-[2.5px] border-emerald-500/30 m-8 rounded-lg pointer-events-none flex items-center justify-center">
                    <div className="w-3.5 h-0.5 bg-emerald-400 absolute top-0"></div>
                    <div className="w-0.5 h-3.5 bg-emerald-400 absolute left-0"></div>
                    <div className="w-0.5 h-3.5 bg-emerald-400 absolute right-0"></div>
                    <div className="w-3.5 h-0.5 bg-emerald-400 absolute bottom-0"></div>
                  </div>
                </div>

                <p className="text-[9px] text-zinc-500 text-center leading-relaxed font-mono uppercase">
                  Hold QR Pass Ticket in front of camera
                </p>
              </div>
            ) : (
              <button
                type="button"
                onClick={startScanner}
                className="w-full py-3 bg-zinc-950 hover:bg-zinc-905 border border-zinc-800 hover:border-zinc-700 rounded-xl flex items-center justify-center gap-2 text-xs font-bold text-indigo-400 hover:text-indigo-300 transition-all cursor-pointer uppercase tracking-wider shadow-sm"
              >
                <Scan className="w-4 h-4 text-indigo-400 animate-pulse" />
                <span>Scan QR Pass with Camera</span>
              </button>
            )}

            {/* Manual Ticket ID Fallback Input form */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleCheckIn(scanInput);
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                placeholder="Or enter Ticket ID (e.g. TKT-ABC...)"
                value={scanInput}
                onChange={(e) => setScanInput(e.target.value)}
                disabled={scanLoading}
                className="flex-grow px-4 py-2.5 bg-zinc-950 border border-zinc-805 focus:border-indigo-500 rounded-xl outline-hidden text-xs placeholder-zinc-650 text-white font-mono transition-colors uppercase"
              />
              <button
                type="submit"
                disabled={scanLoading || !scanInput}
                className="px-5 py-2.5 bg-indigo-650 hover:bg-indigo-600 border border-indigo-700/50 hover:border-indigo-500 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {scanLoading ? "Scanning..." : "Check In"}
              </button>
            </form>
          </div>

          {/* Table Search Filter block */}
          <div className="bg-zinc-900 border border-zinc-800/80 p-5 rounded-2xl space-y-4">
            <h2 className="text-sm font-bold text-zinc-300 uppercase tracking-widest flex items-center gap-2">
              <Search className="w-4 h-4 text-indigo-400" />
              <span>Filter Registry Rows</span>
            </h2>
            <div className="relative">
              <Search className="absolute left-3.5 top-3.5 w-4 h-4 text-zinc-500" />
              <input
                type="text"
                placeholder="Filter by Name, Email or Ticket ID..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 bg-zinc-950 border border-zinc-800 focus:border-indigo-500 rounded-xl outline-hidden text-xs placeholder-zinc-650 text-white transition-colors"
              />
            </div>
          </div>
        </div>

        {/* Registry List table */}
        <div className="bg-zinc-900 border border-zinc-800/85 rounded-2xl overflow-hidden shadow-xl">
          <div className="px-6 py-4 border-b border-zinc-850 flex items-center justify-between">
            <h2 className="text-sm font-bold text-zinc-300 uppercase tracking-wider">Registrant Roster Directory</h2>
            <span className="text-xs font-mono font-semibold text-zinc-400">{filteredRoster.length} rows match</span>
          </div>

          {filteredRoster.length === 0 ? (
            <div className="text-center py-16 text-zinc-500 space-y-2">
              <Users className="w-10 h-10 mx-auto text-zinc-700" />
              <h3 className="text-sm font-bold text-zinc-400">Empty Registry Match</h3>
              <p className="text-xs max-w-sm mx-auto font-medium">
                No active attendee registrations match this name, email or ticket ID query.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[600px]">
                <thead>
                  <tr className="bg-zinc-950 border-b border-zinc-850 text-[10px] font-bold text-zinc-500 uppercase tracking-widest">
                    <th className="py-3 px-6">Attendees</th>
                    <th className="py-3 px-6">Ticket Details</th>
                    <th className="py-3 px-6">Registration Time</th>
                    <th className="py-3 px-6 text-center">Status</th>
                    <th className="py-3 px-6 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-850">
                  {filteredRoster.map((item, idx) => (
                    <tr key={item.id || item._id || `${item.ticketId}-${idx}`} className="hover:bg-zinc-850/20 text-xs transition-colors">
                      <td className="py-4 px-6 space-y-0.5">
                        <div className="font-bold text-zinc-200">{item.attendee?.name || "Anonymous Guest"}</div>
                        <div className="font-medium text-zinc-500 text-[10.5px]">{item.attendee?.email || "guest@eventease.local"}</div>
                      </td>
                      <td className="py-4 px-6 space-y-0.5">
                        <span className="font-mono font-bold text-indigo-400 bg-indigo-500/5 px-2.5 py-1 rounded-md border border-indigo-500/10">
                          {item.ticketId}
                        </span>
                      </td>
                      <td className="py-4 px-6 text-zinc-450">
                        {new Date(item.registrationDate).toLocaleDateString()} at{" "}
                        {new Date(item.registrationDate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </td>
                      <td className="py-4 px-6 text-center">
                        {item.registrationStatus === "registered" && (
                          <span className="inline-block px-2.5 py-1 text-[9px] font-bold uppercase tracking-wider bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 rounded-lg">
                            Active Pass
                          </span>
                        )}
                        {item.registrationStatus === "attended" && (
                          <div className="inline-flex flex-col items-center gap-0.5">
                            <span className="inline-block px-2.5 py-1 text-[9px] font-bold uppercase tracking-wider bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded-lg">
                              Checked In
                            </span>
                            {item.checkInTime && (
                              <span className="text-[8px] font-mono text-zinc-650">
                                {new Date(item.checkInTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </span>
                            )}
                          </div>
                        )}
                        {item.registrationStatus === "cancelled" && (
                          <span className="inline-block px-2.5 py-1 text-[9px] font-bold uppercase tracking-wider bg-rose-500/10 border border-rose-500/20 text-rose-450 rounded-lg">
                            Cancelled
                          </span>
                        )}
                      </td>
                      <td className="py-4 px-6 text-right">
                        {item.registrationStatus === "registered" ? (
                          <button
                            onClick={() => handleCheckIn(item.ticketId)}
                            className="bg-zinc-800 hover:bg-zinc-750 border border-zinc-750 px-3.5 py-1.5 rounded-lg text-[10.5px] font-bold text-white tracking-wide active:scale-95 transition-all text-center cursor-pointer uppercase tracking-wider"
                          >
                            Mark Checked-In
                          </button>
                        ) : (
                          <div className="text-[10px] font-mono text-zinc-600 uppercase font-semibold pr-4">
                            Checked
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

      </div>
    </div>
  );
}
