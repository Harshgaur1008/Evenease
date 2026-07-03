import React, { useState, useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  LineChart,
  Line
} from "recharts";
import { jsPDF } from "jspdf";
import {
  Calendar,
  Users,
  CheckCircle,
  DollarSign,
  ChevronLeft,
  RefreshCw,
  Clock,
  MapPin,
  Tag,
  Activity,
  AlertTriangle,
  Info,
  Download
} from "lucide-react";
import LoadingSpinner from "../components/LoadingSpinner";

interface SingleEventAnalytics {
  event: {
    id: string;
    title: string;
    description: string;
    location: string;
    category: string;
    capacity: number;
    ticketPrice: number;
    image: string;
    date: string;
    createdAt?: string;
  };
  totalRegistrations: number;
  totalCheckedIn: number;
  attendancePercentage: number;
  revenueGenerated: number;
  eventStatus: "upcoming" | "completed" | "cancelled";
  registrationTimeline: Array<{ date: string; count: number }>;
  checkInTimeline: Array<{ date: string; count: number }>;
}

export default function EventPerformance() {
  const { eventId } = useParams<{ eventId: string }>();
  const { token, user } = useAuth();
  
  const [data, setData] = useState<SingleEventAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const fetchEventAnalytics = async (isRefresh = false) => {
    if (!token || !eventId) return;
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setErrorMsg("");

      const response = await fetch(`/api/analytics/event/${eventId}`, {
        headers: {
          Authorization: `Bearer ${token}`,
          "X-User-Role": user?.role || "organizer"
        }
      });
      const resData = await response.json();
      if (!response.ok) {
        throw new Error(resData.message || "Failed to sync event diagnostics.");
      }
      setData(resData);
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || "Could not synchronize individual session statistics.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchEventAnalytics();
  }, [eventId, token]);

  const handleExportPDF = () => {
    if (!data) return;

    try {
      const { event } = data;
      const doc = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: "a4"
      });

      const primaryColor = [79, 70, 229]; // Indigo-600
      const darkColor = [24, 24, 27]; // Zinc-900 / Slate
      const grayColor = [113, 113, 122]; // Zinc-500
      
      const marginX = 20;
      let currentY = 20;

      // Corporate Banner style header block
      doc.setFillColor(24, 24, 27); // Zinc-900 / Dark Header
      doc.rect(0, 0, 210, 42, "F");

      doc.setTextColor(255, 255, 255);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(22);
      doc.text("EventEase Premium Insights", marginX, 16);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(9.5);
      doc.setTextColor(199, 210, 254);
      doc.text("SINGLE SESSION PERFORMANCE & ATTENDANCE RECONCILIATION DISPOSITION", marginX, 22);
      doc.text(`Generated: ${new Date().toLocaleString()} | Tracker ID: ${event.id}`, marginX, 27);
      doc.text(`Active Session: ${event.title}`, marginX, 32);

      currentY = 55;

      doc.setFont("helvetica", "bold");
      doc.setFontSize(13);
      doc.setTextColor(79, 70, 229);
      doc.text("I. Session Metrics Summary", marginX, currentY);
      
      currentY += 2;
      doc.setDrawColor(79, 70, 229);
      doc.setLineWidth(0.6);
      doc.line(marginX, currentY, marginX + 40, currentY);

      currentY += 8;

      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.setTextColor(24, 24, 27);

      const coreMetrics = [
        ["Total Registrations Claimed:", `${data.totalRegistrations} attendees`],
        ["Gate Admittance Scans (Checked-In):", `${data.totalCheckedIn} checked-in`],
        ["Attendance Compliance:", `${data.attendancePercentage}%`],
        ["Aggregate Gross Revenue:", `$${data.revenueGenerated.toLocaleString()}`],
        ["Current Session Status State:", `${data.eventStatus.toUpperCase()}`],
        ["Maximum Threshold Capacity:", `${event.capacity || 100} maximum`]
      ];

      coreMetrics.forEach(([label, value]) => {
        doc.setFont("helvetica", "bold");
        doc.text(label, marginX + 2, currentY);
        doc.setFont("helvetica", "normal");
        doc.text(value, marginX + 85, currentY);
        
        doc.setDrawColor(228, 228, 231);
        doc.setLineWidth(0.25);
        doc.line(marginX, currentY + 3, 190, currentY + 3);
        currentY += 8.5;
      });

      currentY += 5;

      doc.setFont("helvetica", "bold");
      doc.setFontSize(13);
      doc.setTextColor(79, 70, 229);
      doc.text("II. Venue & Campaign Specifications", marginX, currentY);

      currentY += 2;
      doc.line(marginX, currentY, marginX + 40, currentY);

      currentY += 8;

      const detailMetrics = [
        ["Hosted Date Frame:", `${new Date(event.date).toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}`],
        ["Physical Venue / Location:", `${event.location}`],
        ["Single Gate unit pricing:", `$${(event.ticketPrice || 0).toLocaleString()} USD`],
        ["Activity / Event Tag:", `${event.category}`]
      ];

      detailMetrics.forEach(([label, value]) => {
        doc.setFont("helvetica", "bold");
        doc.text(label, marginX + 2, currentY);
        doc.setFont("helvetica", "normal");
        doc.text(value, marginX + 85, currentY);
        
        doc.setDrawColor(228, 228, 231);
        doc.setLineWidth(0.25);
        doc.line(marginX, currentY + 3, 190, currentY + 3);
        currentY += 8.5;
      });

      currentY += 8;

      doc.setFillColor(244, 244, 245);
      doc.rect(marginX, currentY, 170, 22, "F");
      
      doc.setFont("helvetica", "italic");
      doc.setFontSize(8.5);
      doc.setTextColor(82, 82, 91);
      doc.text("Accounting Notice & Disclaimer: The analytics displayed are audited based on user ticketing claims", marginX + 4, currentY + 6);
      doc.text("and actual gate QR admittance transactions logged in the registry.", marginX + 4, currentY + 11);
      doc.text("This document is an autogenerated, certified report, ready for accounting reconciliation.", marginX + 4, currentY + 16);

      currentY = 275;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(113, 113, 122);
      doc.text("EventEase Enterprise - Analytical Reports Division - Strictly Confidential", marginX, currentY);
      doc.text("Page 1 of 1", 180, currentY);

      doc.save(`eventease_performance_${event.id}.pdf`);
    } catch (pdfErr) {
      console.error("PDF Export Failure:", pdfErr);
      alert("Something went wrong while compiling export PDF. Please try again.");
    }
  };

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-zinc-950 border border-zinc-800 p-3 rounded-xl shadow-2xl font-sans text-xs">
          <p className="text-zinc-500 mb-1 font-mono">{label}</p>
          {payload.map((pld: any) => (
            <p key={pld.name} className="font-bold text-white uppercase tracking-wider">
              {pld.name}: <span className="font-mono text-indigo-400 text-sm ml-1">{pld.value}</span>
            </p>
          ))}
        </div>
      );
    }
    return null;
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#050505] flex items-center justify-center p-6">
        <div id="performance-loader" className="max-w-md w-full text-center space-y-4">
          <LoadingSpinner message="Inspecting session logs & registration matrices..." />
          <p className="text-zinc-600 text-[11px] font-mono tracking-widest uppercase animate-pulse">Consulting express router</p>
        </div>
      </div>
    );
  }

  if (errorMsg || !data) {
    return (
      <div className="min-h-screen bg-[#050505] text-zinc-100 flex items-center justify-center p-6">
        <div id="performance-error" className="max-w-md w-full bg-zinc-900 border border-zinc-800 p-8 rounded-3xl text-center space-y-6 shadow-2xl">
          <AlertTriangle className="w-12 h-12 text-rose-500 mx-auto" />
          <h2 className="text-lg font-bold">Diagnostics Unavailable</h2>
          <p className="text-xs text-zinc-400 leading-relaxed">{errorMsg || "The requested metrics are out of range."}</p>
          <div className="flex gap-4 justify-center">
            <Link to="/dashboard" className="px-5 py-2.5 bg-zinc-850 hover:bg-zinc-800 rounded-xl text-xs font-bold transition-all text-zinc-300">
              Back to Workspace
            </Link>
            <button onClick={() => fetchEventAnalytics()} className="px-5 py-2.5 bg-indigo-605 hover:bg-indigo-505 rounded-xl text-xs font-bold transition-all text-white flex items-center gap-1.5 cursor-pointer">
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Re-try Sync</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const { event } = data;

  return (
    <div id="event-performance-page" className="bg-[#050505] min-h-screen text-zinc-100 pb-24 font-sans selection:bg-indigo-500/20">
      
      {/* Dynamic Header */}
      <div className="border-b border-zinc-900 py-12 relative z-10 bg-radial from-indigo-950/10 via-[#050505] to-[#050505]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-6">
            <div>
              <Link to="/dashboard" className="inline-flex items-center gap-1.5 text-xs text-indigo-400 hover:text-indigo-350 transition-colors uppercase font-mono tracking-wider mb-4">
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>workspace Dashboard</span>
              </Link>
              
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="px-2.5 py-0.5 text-[9px] font-bold text-indigo-400 bg-indigo-500/10 border border-indigo-500/25 rounded-md uppercase tracking-wider">
                  {event.category}
                </span>
                <span className={`px-2.5 py-0.5 text-[9px] font-bold uppercase rounded-md border ${data.eventStatus === "completed" ? "bg-zinc-800 text-zinc-400 border-zinc-700" : "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"}`}>
                  {data.eventStatus}
                </span>
                <span className="text-[10px] text-zinc-500 font-semibold font-mono">ID: {event.id}</span>
              </div>

              <h1 className="text-xl sm:text-3xl font-extrabold tracking-tight text-white mt-3.5">
                {event.title}
              </h1>
              
              <p className="text-xs text-zinc-450 mt-1.5 max-w-xl font-medium leading-relaxed">
                {event.description || "No session summaries cataloged."}
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                id="perf-refresh-btn"
                onClick={() => fetchEventAnalytics(true)}
                disabled={refreshing}
                className="p-3 bg-zinc-900 border border-zinc-805 hover:border-zinc-710 text-zinc-300 rounded-xl transition-all disabled:opacity-50 cursor-pointer flex items-center justify-center"
                title="Refresh Analytics"
              >
                <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin text-indigo-400" : ""}`} />
              </button>

              <button
                id="perf-export-pdf-btn"
                onClick={handleExportPDF}
                className="px-5 py-3 bg-indigo-600 hover:bg-indigo-500 hover:shadow-lg hover:shadow-indigo-600/20 text-white font-bold text-xs rounded-xl flex items-center gap-2 cursor-pointer uppercase tracking-wider transition-all"
              >
                <Download className="w-4.5 h-4.5" />
                <span>Export PDF Report</span>
              </button>

              <Link
                to={`/event/${event.id}`}
                className="px-5 py-3 bg-zinc-900 border border-zinc-810 hover:border-zinc-700 text-zinc-200 hover:text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-all"
              >
                <span>View Event Hub</span>
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Grid Container */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-10">

        {/* Overview Row Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          
          {/* Section 1: Detailed Metadata Info */}
          <div className="lg:col-span-1 bg-zinc-900/60 border border-zinc-850 p-6 rounded-3xl space-y-5 shadow-xl">
            <h3 className="text-xs font-bold text-zinc-400 tracking-widest uppercase border-b border-zinc-800 pb-3">Session Profile</h3>
            
            <div className="space-y-4">
              <div className="flex gap-3 items-start">
                <Calendar className="w-4.5 h-4.5 text-indigo-400 mt-0.5 flex-shrink-0" />
                <div>
                  <span className="text-[10px] text-zinc-550 block font-semibold uppercase">Schedule Date</span>
                  <p className="text-xs text-zinc-200 mt-0.5 font-bold font-mono">
                    {new Date(event.date).toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
                  </p>
                </div>
              </div>

              <div className="flex gap-3 items-start">
                <MapPin className="w-4.5 h-4.5 text-indigo-400 mt-0.5 flex-shrink-0" />
                <div>
                  <span className="text-[10px] text-zinc-550 block font-semibold uppercase">Location Frame</span>
                  <p className="text-xs text-zinc-200 mt-0.5 font-bold leading-relaxed">{event.location}</p>
                </div>
              </div>

              <div className="flex gap-3 items-start">
                <DollarSign className="w-4.5 h-4.5 text-indigo-400 mt-0.5 flex-shrink-0" />
                <div>
                  <span className="text-[10px] text-zinc-550 block font-semibold uppercase">Gate Rate (Pricing)</span>
                  <p className="text-xs text-zinc-200 mt-0.5 font-bold font-mono">
                    {event.ticketPrice > 0 ? `$${event.ticketPrice.toLocaleString()} USD` : "Free Entrance"}
                  </p>
                </div>
              </div>

              <div className="flex gap-3 items-start">
                <Clock className="w-4.5 h-4.5 text-indigo-400 mt-0.5 flex-shrink-0" />
                <div>
                  <span className="text-[10px] text-zinc-550 block font-semibold uppercase">Created On</span>
                  <p className="text-xs text-zinc-300 mt-0.5 font-bold font-mono">
                    {event.createdAt ? new Date(event.createdAt).toLocaleDateString() : "Historical Log"}
                  </p>
                </div>
              </div>
            </div>

            {event.image && (
              <div className="pt-3">
                <img
                  src={event.image}
                  alt={event.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-32 object-cover rounded-xl border border-zinc-800"
                />
              </div>
            )}
          </div>

          {/* Section 2: Core Key Metrics Panels */}
          <div className="lg:col-span-2 space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              
              {/* Card 1: Registrations */}
              <div className="bg-zinc-905 border border-zinc-850 p-5 rounded-2xl relative overflow-hidden">
                <span className="text-[10px] text-purple-400 bg-purple-500/10 px-1.5 py-0.5 rounded-md font-bold uppercase tracking-widest leading-none block w-fit">Registrations</span>
                <h4 className="text-2xl font-extrabold text-white mt-3 font-mono">{data.totalRegistrations}</h4>
                <p className="text-[10px] text-zinc-550 mt-1.5">Capacity limit: {event.capacity || 100}</p>
              </div>

              {/* Card 2: Checked In */}
              <div className="bg-zinc-905 border border-zinc-850 p-5 rounded-2xl relative overflow-hidden">
                <span className="text-[10px] text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded-md font-bold uppercase tracking-widest leading-none block w-fit">Checked-In</span>
                <h4 className="text-2xl font-extrabold text-white mt-3 font-mono">{data.totalCheckedIn}</h4>
                <p className="text-[10px] text-zinc-550 mt-1.5">Verified barcodes</p>
              </div>

              {/* Card 3: Attendance Coeff */}
              <div className="bg-zinc-905 border border-zinc-850 p-5 rounded-2xl relative overflow-hidden">
                <span className="text-[10px] text-indigo-400 bg-indigo-500/10 px-1.5 py-0.5 rounded-md font-bold uppercase tracking-widest leading-none block w-fit">Attendance</span>
                <h4 className="text-2xl font-extrabold text-white mt-3 font-mono">{data.attendancePercentage}%</h4>
                <p className="text-[10px] text-zinc-550 mt-1.5">Entry percentage</p>
              </div>

              {/* Card 4: Revenue */}
              <div className="bg-zinc-905 border border-zinc-850 p-5 rounded-2xl relative overflow-hidden">
                <span className="text-[10px] text-yellow-400 bg-yellow-500/10 px-1.5 py-0.5 rounded-md font-bold uppercase tracking-widest leading-none block w-fit">Revenue</span>
                <h4 className="text-2.5xl font-extrabold text-white mt-3 font-mono">${data.revenueGenerated.toLocaleString()}</h4>
                <p className="text-[10px] text-zinc-550 mt-1.5">Secured deposits</p>
              </div>

            </div>

            {/* Performance charts inside list section */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-2">
              
              {/* Registration Timeline Chart */}
              <div id="perf-chart-reg-timeline" className="bg-zinc-900/40 border border-zinc-850 p-6 rounded-2xl space-y-4">
                <div>
                  <h4 className="text-xs font-bold text-zinc-300 tracking-wider uppercase flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5 text-purple-400" />
                    <span>Registration Flow</span>
                  </h4>
                  <p className="text-[10px] text-zinc-505 mt-0.5">Seat reserve timelines</p>
                </div>

                <div className="h-[180px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={data.registrationTimeline} margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
                      <defs>
                        <linearGradient id="perfReg" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#a855f7" stopOpacity={0.25}/>
                          <stop offset="95%" stopColor="#a855f7" stopOpacity={0}/>
                        </linearGradient>
                      </defs>
                      <CartesianGrid stroke="#1c1c24" strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="date" stroke="#52525b" fontSize={9} tickLine={false} axisLine={false} />
                      <YAxis stroke="#52525b" fontSize={9} tickLine={false} axisLine={false} allowDecimals={false} />
                      <Tooltip content={<CustomTooltip />} />
                      <Area type="monotone" dataKey="count" name="Registrations" stroke="#a855f7" strokeWidth={2} fillOpacity={1} fill="url(#perfReg)" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Attendance Timeline Chart */}
              <div id="perf-chart-checkin-timeline" className="bg-zinc-900/40 border border-zinc-850 p-6 rounded-2xl space-y-4">
                <div>
                  <h4 className="text-xs font-bold text-zinc-300 tracking-wider uppercase flex items-center gap-1.5">
                    <CheckCircle className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Check-In flow (Entries)</span>
                  </h4>
                  <p className="text-[10px] text-zinc-505 mt-0.5">Barcodes scanned timelines</p>
                </div>

                <div className="h-[180px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.checkInTimeline} margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
                      <CartesianGrid stroke="#1c1c24" strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="date" stroke="#52525b" fontSize={9} tickLine={false} axisLine={false} />
                      <YAxis stroke="#52525b" fontSize={9} tickLine={false} axisLine={false} allowDecimals={false} />
                      <Tooltip content={<CustomTooltip />} />
                      <Bar dataKey="count" name="Entries" fill="#10b981" radius={[4, 4, 0, 0]} barSize={16} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

            </div>

          </div>

        </div>

      </div>
    </div>
  );
}
