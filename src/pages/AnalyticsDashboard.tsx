import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { jsPDF } from "jspdf";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  LineChart,
  Line,
  AreaChart,
  Area
} from "recharts";
import {
  TrendingUp,
  Users,
  CheckCircle,
  DollarSign,
  Calendar,
  ChevronLeft,
  Download,
  RefreshCw,
  SlidersHorizontal,
  Clock,
  CheckSquare,
  AlertTriangle,
  XSquare
} from "lucide-react";
import LoadingSpinner from "../components/LoadingSpinner";

interface AnalyticalOverview {
  totalEvents: number;
  totalRegistrations: number;
  totalAttendees: number;
  attendanceRate: number;
  totalRevenue: number;
  upcomingEvents: number;
  completedEvents: number;
  cancelledEvents: number;
  monthlyEventTrend: Array<{ name: string; events: number }>;
  registrationTrend: Array<{ date: string; registrations: number }>;
  attendanceTrend: Array<{ date: string; attendance: number }>;
  revenueTrend: Array<{ date: string; revenue: number }>;
}

export default function AnalyticsDashboard() {
  const { user, token } = useAuth();
  const [data, setData] = useState<AnalyticalOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const fetchAnalytics = async (isRefresh = false) => {
    if (!token) return;
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setErrorMsg("");

      const response = await fetch("/api/analytics/overview", {
        headers: {
          Authorization: `Bearer ${token}`,
          "X-User-Role": user?.role || "organizer"
        }
      });
      const resData = await response.json();
      if (!response.ok) {
        throw new Error(resData.message || "Failed to sync overview statistics.");
      }
      setData(resData);
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || "Unable to acquire analytical indices.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchAnalytics();
  }, [token]);

  // Generate and Export PDF report
  const handleExportPDF = () => {
    if (!data) return;

    try {
      const doc = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: "a4"
      });

      // 1. Theme Styling & Colors (Deep Indigo Accent)
      const primaryColor = [79, 70, 229]; // RGB for Indigo-600
      const darkColor = [17, 24, 39]; // RGB for Slate-900
      const grayColor = [107, 114, 128]; // RGB Gray
      
      // Document Margin & Layout parameters
      const marginX = 20;
      let currentY = 20;

      // Header background block
      doc.setFillColor(31, 41, 55); // Slate-800
      doc.rect(0, 0, 210, 42, "F");

      // Header Text
      doc.setTextColor(255, 255, 255);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(22);
      doc.text("EventEase Enterprise", marginX, 16);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.setTextColor(199, 210, 254);
      doc.text("ORGANIZER ANALYTICS PERFORMANCE RECONCILIATION SUMMARY", marginX, 22);
      doc.text(`Generated: ${new Date().toLocaleString()} | Organizer UID: ${user?.id || "N/A"}`, marginX, 27);
      doc.text(`Authorized Officer: ${user?.name || "Verified Coordinator"}`, marginX, 32);

      currentY = 55;

      // Section 1: Core Key Performance Indicators (KIP)
      doc.setFont("helvetica", "bold");
      doc.setFontSize(14);
      doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);
      doc.text("I. Executive Metrics Summary", marginX, currentY);
      
      // Short horizontal accent line
      currentY += 2.5;
      doc.setDrawColor(primaryColor[0], primaryColor[1], primaryColor[2]);
      doc.setLineWidth(0.6);
      doc.line(marginX, currentY, 60, currentY);

      currentY += 8;

      // Setup clean table grid columns for metrics
      doc.setFont("helvetica", "normal");
      doc.setFontSize(11);
      doc.setTextColor(darkColor[0], darkColor[1], darkColor[2]);

      // Metrics definitions & values
      const coreMetrics = [
        ["Total Events Created:", `${data.totalEvents} campaigns`],
        ["Total Active Registrations:", `${data.totalRegistrations} check-ins`],
        ["Confirmed Attendees Checked-in:", `${data.totalAttendees} entries`],
        ["Combined Event Attendance Rate:", `${data.attendanceRate}%`],
        ["Aggregate Revenue Generated:", `$${data.totalRevenue.toLocaleString()}`]
      ];

      coreMetrics.forEach(([label, value]) => {
        doc.setFont("helvetica", "bold");
        doc.text(label, marginX + 2, currentY);
        doc.setFont("helvetica", "normal");
        // Right align or space values
        doc.text(value, marginX + 85, currentY);
        
        // Solid light grey spacer line
        doc.setDrawColor(229, 231, 235);
        doc.setLineWidth(0.2);
        doc.line(marginX, currentY + 3, 190, currentY + 3);
        currentY += 9;
      });

      currentY += 5;

      // Section 2: Distribution Metrics
      doc.setFont("helvetica", "bold");
      doc.setFontSize(14);
      doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);
      doc.text("II. Active Schedule Distribution", marginX, currentY);

      currentY += 2.5;
      doc.line(marginX, currentY, 60, currentY);

      currentY += 8;

      const scheduleMetrics = [
        ["Upcoming Scheduled Gathers:", `${data.upcomingEvents} active`],
        ["Completed Past Assemblies:", `${data.completedEvents} sessions`],
        ["Impact / Cancelled Registrations:", `${data.cancelledEvents} logs`]
      ];

      scheduleMetrics.forEach(([label, value]) => {
        doc.setFont("helvetica", "bold");
        doc.text(label, marginX + 2, currentY);
        doc.setFont("helvetica", "normal");
        doc.text(value, marginX + 85, currentY);
        
        doc.setDrawColor(229, 231, 235);
        doc.setLineWidth(0.2);
        doc.line(marginX, currentY + 3, 190, currentY + 3);
        currentY += 9;
      });

      currentY += 12;

      // Section 3: Performance Audit Affirmation
      doc.setFillColor(243, 244, 246); // Light gray alert block
      doc.rect(marginX, currentY, 170, 24, "F");
      
      doc.setFont("helvetica", "italic");
      doc.setFontSize(9.5);
      doc.setTextColor(75, 85, 99);
      doc.text("Notice of Affirmation and Disclaimer: The indicators shown above are calculated based", marginX + 4, currentY + 7);
      doc.text("on actual database registrations, Firestore-linked synchronization logs, and tickets database.", marginX + 4, currentY + 12);
      doc.text("This document constitutes an autogenerated, official, real-time workspace reconcile ledger.", marginX + 4, currentY + 17);

      // Footnote
      currentY = 275;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      doc.setTextColor(grayColor[0], grayColor[1], grayColor[2]);
      doc.text("EventEase Inc. - High Resolution Real-Time Analytics Portal - Confined Use Only", marginX, currentY);
      doc.text("Page 1 of 1", 180, currentY);

      // Save PDF file
      doc.save(`eventease_analytics_report_${new Date().toISOString().split("T")[0]}.pdf`);
    } catch (pdfErr) {
      console.error("PDF Export Failure:", pdfErr);
      alert("Something went wrong while exporting PDF report. Please try again.");
    }
  };

  // Render Charts tooltips beautifully in Dark mode style
  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-zinc-950 border border-zinc-800 p-3 rounded-xl shadow-2xl font-sans text-xs">
          <p className="text-zinc-400 mb-1 font-mono">{label}</p>
          {payload.map((pld: any) => (
            <p key={pld.name} className="font-bold uppercase tracking-wider" style={{ color: pld.color || pld.fill }}>
              {pld.name}: <span className="font-mono text-white text-sm ml-1">{typeof pld.value === "number" && pld.name.toLowerCase().includes("revenue") ? `$${pld.value.toLocaleString()}` : pld.value}</span>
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
        <div id="analytics-loader" className="max-w-md w-full text-center space-y-4">
          <LoadingSpinner message="Consolidating enterprise statistics, please stand by..." />
          <p className="text-zinc-600 text-[11px] font-mono tracking-widest uppercase animate-pulse">Running hybrid aggregation checks</p>
        </div>
      </div>
    );
  }

  if (errorMsg || !data) {
    return (
      <div className="min-h-screen bg-[#050505] text-zinc-100 flex items-center justify-center p-6">
        <div id="analytics-error" className="max-w-md w-full bg-zinc-900 border border-zinc-800 p-8 rounded-3xl text-center space-y-6 shadow-2xl">
          <AlertTriangle className="w-12 h-12 text-amber-500 mx-auto" />
          <h2 className="text-lg font-bold">Analytics Unavailable</h2>
          <p className="text-xs text-zinc-400 leading-relaxed">{errorMsg || "Unable to acquire analytical metric arrays."}</p>
          <div className="flex gap-4 justify-center">
            <Link to="/dashboard" className="px-5 py-2.5 bg-zinc-850 hover:bg-zinc-800 rounded-xl text-xs font-bold transition-all text-zinc-300">
              Back to Workspace
            </Link>
            <button onClick={() => fetchAnalytics()} className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 rounded-xl text-xs font-bold transition-all text-white flex items-center gap-1.5 cursor-pointer">
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry Sync</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div id="analytics-dashboard-page" className="bg-[#050505] min-h-screen text-zinc-100 pb-24 font-sans selection:bg-indigo-500/20">
      
      {/* Decorative Blur Spheres */}
      <div className="absolute top-20 left-10 w-[240px] h-[240px] bg-indigo-600/5 rounded-full blur-[80px] pointer-events-none"></div>
      <div className="absolute bottom-1/4 right-5 w-[300px] h-[300px] bg-violet-600/5 rounded-full blur-[100px] pointer-events-none"></div>

      {/* Header Container */}
      <div className="border-b border-zinc-900 py-12 relative z-10 bg-radial from-indigo-950/20 via-[#050505] to-[#050505]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
            <div>
              <Link to="/dashboard" className="inline-flex items-center gap-1.5 text-xs text-indigo-400 hover:text-indigo-350 transition-colors uppercase font-mono tracking-wider mb-3">
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>workspace Dashboard</span>
              </Link>
              <h1 className="text-2xl sm:text-3xl.5 font-extrabold tracking-tight text-white flex items-center gap-3">
                <SlidersHorizontal className="w-8 h-8 text-indigo-505" />
                <span>Performance Insights</span>
              </h1>
              <p className="text-xs text-zinc-450 mt-1.5 font-medium max-w-xl">
                Aggressive metrics accounting, timeline conversions, and comprehensive campaign reporting for your hosted experiences.
              </p>
            </div>

            <div className="flex gap-3">
              <button
                id="analytics-refresh-btn"
                onClick={() => fetchAnalytics(true)}
                disabled={refreshing}
                className="p-3 bg-zinc-900 border border-zinc-800 hover:border-zinc-700 text-zinc-300 rounded-xl transition-all disabled:opacity-50 cursor-pointer flex items-center justify-center"
                title="Refresh Analytical Indices"
              >
                <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin text-indigo-400" : ""}`} />
              </button>

              <button
                id="analytics-export-pdf-btn"
                onClick={handleExportPDF}
                className="px-5 py-3 bg-indigo-650 hover:bg-indigo-505 hover:shadow-lg hover:shadow-indigo-600/20 text-white font-bold text-xs rounded-xl flex items-center gap-2 cursor-pointer uppercase tracking-wider transition-all"
              >
                <Download className="w-4.5 h-4.5" />
                <span>Export PDF Report</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Core Grid Body */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-10">

        {/* Analytics Widgets (KPI Cards) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
          
          {/* Total Events Widget */}
          <div className="bg-zinc-900/80 border border-zinc-850 p-6 rounded-2xl relative overflow-hidden group hover:border-[#4f46e5]/45 transition-all">
            <div className="absolute top-0 right-0 w-16 h-16 bg-indigo-500/5 rounded-bl-[40px] flex items-center justify-center">
              <Calendar className="w-5 h-5 text-indigo-400" />
            </div>
            <p className="text-[10px] font-mono font-bold text-zinc-500 uppercase tracking-widest">Total Gathers</p>
            <h3 className="text-2.5xl sm:text-3xl font-extrabold text-white mt-2 font-mono">{data.totalEvents}</h3>
            <div className="flex items-center gap-1.5 text-[10px] text-zinc-400 mt-2 font-normal">
              <span className="text-emerald-400 font-bold bg-emerald-500/10 px-1.5 py-0.5 rounded-sm">{data.upcomingEvents} upcoming</span>
              <span>• {data.completedEvents} past</span>
            </div>
          </div>

          {/* Registrations Widget */}
          <div className="bg-zinc-900/80 border border-zinc-850 p-6 rounded-2xl relative overflow-hidden group hover:border-[#a855f7]/45 transition-all">
            <div className="absolute top-0 right-0 w-16 h-16 bg-purple-500/5 rounded-bl-[40px] flex items-center justify-center">
              <Users className="w-5 h-5 text-purple-400" />
            </div>
            <p className="text-[10px] font-mono font-bold text-zinc-505 uppercase tracking-widest">Registrations</p>
            <h3 className="text-2.5xl sm:text-3xl font-extrabold text-white mt-2 font-mono">{data.totalRegistrations}</h3>
            <div className="flex items-center gap-1.5 text-[10px] text-zinc-400 mt-2">
              <span className="text-red-400 font-bold bg-red-400/10 px-1.5 py-0.5 rounded-sm">{data.cancelledEvents} cancellations</span>
              <span>across campaigns</span>
            </div>
          </div>

          {/* Attendance Rate Widget */}
          <div className="bg-zinc-900/80 border border-zinc-850 p-6 rounded-2xl relative overflow-hidden group hover:border-[#10b981]/45 transition-all">
            <div className="absolute top-0 right-0 w-16 h-16 bg-emerald-500/5 rounded-bl-[40px] flex items-center justify-center">
              <CheckCircle className="w-5 h-5 text-emerald-400" />
            </div>
            <p className="text-[10px] font-mono font-bold text-zinc-505 uppercase tracking-widest">Attendance Coefficient</p>
            <h3 className="text-2.5xl sm:text-3xl font-extrabold text-white mt-2 font-mono">{data.attendanceRate}%</h3>
            <div className="flex items-center gap-1.5 text-[10px] text-zinc-400 mt-2 font-medium">
              <span className="text-emerald-400 font-bold">{data.totalAttendees} verified guests</span>
              <span>authorized checks</span>
            </div>
          </div>

          {/* Revenue Widget */}
          <div className="bg-zinc-900/80 border border-zinc-850 p-6 rounded-2xl relative overflow-hidden group hover:border-[#eab308]/45 transition-all">
            <div className="absolute top-0 right-0 w-16 h-16 bg-yellow-500/5 rounded-bl-[40px] flex items-center justify-center">
              <DollarSign className="w-5 h-5 text-yellow-400" />
            </div>
            <p className="text-[10px] font-mono font-bold text-zinc-520 uppercase tracking-widest">Acquired Earnings</p>
            <h3 className="text-2.5xl sm:text-3xl font-extrabold text-white mt-2 font-mono">${data.totalRevenue.toLocaleString()}</h3>
            <div className="flex items-center gap-1.5 text-[10px] text-zinc-400 mt-2">
              <span className="text-indigo-400 font-bold">Paid Tickets</span>
              <span>gated directories</span>
            </div>
          </div>

        </div>

        {/* Charts Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mt-10">

          {/* Monthly Event Creation Chart */}
          <div id="chart-monthly-creation" className="bg-zinc-900/40 border border-zinc-850 p-6 rounded-3xl shadow-xl">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h3 className="text-sm font-bold text-zinc-200 tracking-wider uppercase">Hosted Campaigns Trend</h3>
                <p className="text-[10.5px] text-zinc-505 mt-0.5">Events published monthly in directory accounts</p>
              </div>
              <Calendar className="w-4 h-4 text-zinc-505" />
            </div>

            <div className="h-[260px] w-full">
              {data.monthlyEventTrend.length === 0 ? (
                <div className="h-full flex items-center justify-center border border-dashed border-zinc-800 rounded-2xl text-zinc-600 text-xs">
                  Awaiting creation timestamps...
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.monthlyEventTrend} margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
                    <CartesianGrid stroke="#18181b" strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="name" stroke="#52525b" fontSize={10} tickLine={false} axisLine={false} />
                    <YAxis stroke="#52525b" fontSize={10} tickLine={false} axisLine={false} allowDecimals={false} />
                    <Tooltip content={<CustomTooltip />} cursor={{ fill: '#ffffff05' }} />
                    <Bar dataKey="events" name="Events Held" fill="#4f46e5" radius={[6, 6, 0, 0]} barSize={28} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          {/* Registration Trend Chart */}
          <div id="chart-registration-trend" className="bg-zinc-900/40 border border-zinc-850 p-6 rounded-3xl shadow-xl">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h3 className="text-sm font-bold text-zinc-200 tracking-wider uppercase">RSVP Timeline Flow</h3>
                <p className="text-[10.5px] text-zinc-505 mt-0.5">Registrations claimed on chronological days</p>
              </div>
              <TrendingUp className="w-4 h-4 text-zinc-505" />
            </div>

            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.registrationTrend} margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
                  <defs>
                    <linearGradient id="regGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#a855f7" stopOpacity={0.25}/>
                      <stop offset="95%" stopColor="#a855f7" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#18181b" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="date" stroke="#52525b" fontSize={10} tickLine={false} axisLine={false} />
                  <YAxis stroke="#52525b" fontSize={10} tickLine={false} axisLine={false} allowDecimals={false} />
                  <Tooltip content={<CustomTooltip />} />
                  <Area type="monotone" dataKey="registrations" name="RSVPs Claimed" stroke="#a855f7" strokeWidth={2.5} fillOpacity={1} fill="url(#regGrad)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Attendance Trend Chart */}
          <div id="chart-attendance-trend" className="bg-zinc-900/40 border border-[#1e1e24] p-6 rounded-3xl shadow-xl">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h3 className="text-sm font-bold text-zinc-200 tracking-wider uppercase">Gate Verification Flow</h3>
                <p className="text-[10.5px] text-zinc-505 mt-0.5">Checked-in attendees on continuous metrics</p>
              </div>
              <CheckCircle className="w-4 h-4 text-zinc-505" />
            </div>

            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.attendanceTrend} margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
                  <CartesianGrid stroke="#18181b" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="date" stroke="#52525b" fontSize={10} tickLine={false} axisLine={false} />
                  <YAxis stroke="#52525b" fontSize={10} tickLine={false} axisLine={false} allowDecimals={false} />
                  <Tooltip content={<CustomTooltip />} />
                  <Line type="monotone" dataKey="attendance" name="Guests Verified" stroke="#10b981" strokeWidth={3} dot={{ fill: '#10b981', r: 4 }} activeDot={{ r: 6 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Revenue Trend Chart */}
          <div id="chart-revenue-trend" className="bg-zinc-900/40 border border-zinc-850 p-6 rounded-3xl shadow-xl">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h3 className="text-sm font-bold text-zinc-200 tracking-wider uppercase">Capital Accruement Velocity</h3>
                <p className="text-[10.5px] text-zinc-505 mt-0.5">Settled income timeline conversions (USD)</p>
              </div>
              <DollarSign className="w-4 h-4 text-zinc-550" />
            </div>

            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.revenueTrend} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#eab308" stopOpacity={0.25}/>
                      <stop offset="95%" stopColor="#eab308" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#18181b" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="date" stroke="#52525b" fontSize={10} tickLine={false} axisLine={false} />
                  <YAxis stroke="#52525b" fontSize={10} tickLine={false} axisLine={false} />
                  <Tooltip content={<CustomTooltip />} />
                  <Area type="monotone" dataKey="revenue" name="Revenue Invoiced" stroke="#eab308" strokeWidth={2.5} fillOpacity={1} fill="url(#revGrad)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

        </div>

      </div>
    </div>
  );
}
