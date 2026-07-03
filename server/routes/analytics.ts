import { Router, Response } from "express";
import { EventModel, localEventStore } from "../models/Event.ts";
import { RegistrationModel, localRegistrationStore } from "../models/Registration.ts";
import { TicketModel } from "../models/Ticket.ts";
import { verifyToken, requireRole, AuthenticatedRequest } from "../middleware/auth.ts";
import { getDbStatus } from "../config/db.ts";

const router = Router();

// Helper to format date into YYYY-MM-DD
function formatDate(date: Date): string {
  const d = new Date(date);
  if (isNaN(d.getTime())) return "Unknown";
  return d.toISOString().split("T")[0];
}

// Helper to get 3-letter month name
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function formatMonth(date: Date): string {
  const d = new Date(date);
  if (isNaN(d.getTime())) return "Unknown";
  return `${MONTHS[d.getMonth()]} ${d.getFullYear().toString().substring(2)}`;
}

// 1. ORGANIZER OVERVIEW (GET /api/analytics/overview)
router.get("/overview", verifyToken, requireRole(["organizer"]), async (req: AuthenticatedRequest, res: Response): Promise<any> => {
  try {
    const organizerId = req.user!.id;
    const dbStatus = getDbStatus();
    const now = new Date();

    let events: any[] = [];
    let registrations: any[] = [];

    // Query source based on connection mode
    if (!dbStatus.fallback) {
      events = await EventModel.find({ organizerId }).lean();
      const eventIds = events.map(e => e._id.toString());
      registrations = await RegistrationModel.find({ event: { $in: eventIds } }).lean();
    } else {
      events = localEventStore.filter(e => e.organizerId === organizerId);
      const eventIds = events.map(e => e.id);
      registrations = localRegistrationStore.filter(r => eventIds.includes(r.event));
    }

    // A. Stats Calculation
    const totalEvents = events.length;
    const activeRegistrations = registrations.filter(r => r.registrationStatus !== "cancelled");
    const totalRegistrations = activeRegistrations.length;
    const totalAttendees = registrations.filter(r => r.registrationStatus === "attended").length;
    
    const attendanceRate = totalRegistrations > 0 
      ? Math.round((totalAttendees / totalRegistrations) * 100) 
      : 0;

    // Sum matching ticket price for active registrations
    let totalRevenue = 0;
    activeRegistrations.forEach(reg => {
      const matchEvent = events.find(e => {
        const eId = e._id ? e._id.toString() : e.id;
        return eId === reg.event;
      });
      const price = matchEvent ? (matchEvent.ticketPrice || 0) : 0;
      totalRevenue += price;
    });

    const upcomingEvents = events.filter(e => new Date(e.date) > now).length;
    const completedEvents = events.filter(e => new Date(e.date) <= now).length;
    // An event can be considered cancelled if all its registrations are cancelled, or if it doesn't have any capacity, let's keep it simple at 0 (or registrations cancelled map count)
    const cancelledEvents = registrations.filter(r => r.registrationStatus === "cancelled").length > 0 ? 1 : 0;

    // B. Trends Calculations (grouping)
    // 1. Monthly Event Creation Trend
    const eventTrendMap: { [key: string]: number } = {};
    events.forEach(e => {
      const m = formatMonth(e.createdAt || e.date);
      eventTrendMap[m] = (eventTrendMap[m] || 0) + 1;
    });

    // Make sure we have at least some default month ranges for visualization
    const monthlyEventTrend = Object.keys(eventTrendMap).map(month => ({
      name: month,
      events: eventTrendMap[month]
    })).sort((a, b) => {
      const partsA = a.name.split(" ");
      const partsB = b.name.split(" ");
      return MONTHS.indexOf(partsA[0]) - MONTHS.indexOf(partsB[0]);
    });

    // 2. Registrations Trend & Attendance Trend & Revenue Trend by Date
    const registrationTrendMap: { [key: string]: number } = {};
    const attendanceTrendMap: { [key: string]: number } = {};
    const revenueTrendMap: { [key: string]: number } = {};

    // Initialize map with event dates & last 10 days to make graph look beautiful even if empty
    for (let i = 9; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const str = formatDate(d);
      registrationTrendMap[str] = 0;
      attendanceTrendMap[str] = 0;
      revenueTrendMap[str] = 0;
    }

    registrations.forEach(r => {
      const dateStr = formatDate(r.registrationDate || r.createdAt);
      if (registrationTrendMap[dateStr] === undefined) {
        registrationTrendMap[dateStr] = 0;
      }
      if (r.registrationStatus !== "cancelled") {
        registrationTrendMap[dateStr] += 1;
      }
    });

    registrations.forEach(r => {
      if (r.registrationStatus === "attended" && r.checkInTime) {
        const dateStr = formatDate(r.checkInTime);
        if (attendanceTrendMap[dateStr] === undefined) {
          attendanceTrendMap[dateStr] = 0;
        }
        attendanceTrendMap[dateStr] += 1;
      }
    });

    activeRegistrations.forEach(r => {
      const dateStr = formatDate(r.registrationDate || r.createdAt);
      const matchEvent = events.find(e => {
        const eId = e._id ? e._id.toString() : e.id;
        return eId === r.event;
      });
      const price = matchEvent ? (matchEvent.ticketPrice || 0) : 0;
      if (revenueTrendMap[dateStr] === undefined) {
        revenueTrendMap[dateStr] = 0;
      }
      revenueTrendMap[dateStr] += price;
    });

    const registrationTrend = Object.keys(registrationTrendMap).map(d => ({
      date: d,
      registrations: registrationTrendMap[d]
    })).sort((a, b) => a.date.localeCompare(b.date));

    const attendanceTrend = Object.keys(attendanceTrendMap).map(d => ({
      date: d,
      attendance: attendanceTrendMap[d]
    })).sort((a, b) => a.date.localeCompare(b.date));

    const revenueTrend = Object.keys(revenueTrendMap).map(d => ({
      date: d,
      revenue: revenueTrendMap[d]
    })).sort((a, b) => a.date.localeCompare(b.date));

    res.json({
      totalEvents,
      totalRegistrations,
      totalAttendees,
      attendanceRate,
      totalRevenue,
      upcomingEvents,
      completedEvents,
      cancelledEvents,
      monthlyEventTrend,
      registrationTrend,
      attendanceTrend,
      revenueTrend
    });
  } catch (error) {
    console.error("Failed loading organizer overview analytics:", error);
    res.status(500).json({ message: "Unable to synthesize organizational indicators." });
  }
});

// 2. INDIVIDUAL EVENT PERFORMANCE INSIGHTS (GET /api/analytics/event/:eventId)
router.get("/event/:eventId", verifyToken, requireRole(["organizer"]), async (req: AuthenticatedRequest, res: Response): Promise<any> => {
  try {
    const { eventId } = req.params;
    const dbStatus = getDbStatus();
    const now = new Date();

    let event: any = null;
    let registrations: any[] = [];

    if (!dbStatus.fallback) {
      event = await EventModel.findById(eventId).lean();
      if (event) {
        registrations = await RegistrationModel.find({ event: eventId }).lean();
      }
    } else {
      event = localEventStore.find(e => e.id === eventId);
      if (event) {
        registrations = localRegistrationStore.filter(r => r.event === eventId);
      }
    }

    if (!event) {
      return res.status(404).json({ message: "The requested event was not found." });
    }

    const totalRegistrations = registrations.filter(r => r.registrationStatus !== "cancelled").length;
    const totalCheckedIn = registrations.filter(r => r.registrationStatus === "attended").length;
    
    const attendancePercentage = totalRegistrations > 0
      ? Math.round((totalCheckedIn / totalRegistrations) * 100)
      : 0;

    const ticketPrice = event.ticketPrice || 0;
    const revenueGenerated = totalRegistrations * ticketPrice;

    // Event status computation
    const eventTime = new Date(event.date);
    let eventStatus: "upcoming" | "completed" | "cancelled" = "upcoming";
    if (eventTime < now) {
      eventStatus = "completed";
    }

    // Registrations & Check-In Timeline
    const regTimelineMap: { [key: string]: number } = {};
    const checkinTimelineMap: { [key: string]: number } = {};

    // Base timeline (past 7 days to now)
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const str = formatDate(d);
      regTimelineMap[str] = 0;
      checkinTimelineMap[str] = 0;
    }

    registrations.forEach(r => {
      if (r.registrationStatus !== "cancelled") {
        const dStr = formatDate(r.registrationDate || r.createdAt);
        if (regTimelineMap[dStr] === undefined) regTimelineMap[dStr] = 0;
        regTimelineMap[dStr] += 1;
      }
    });

    registrations.forEach(r => {
      if (r.registrationStatus === "attended" && r.checkInTime) {
        const dStr = formatDate(r.checkInTime);
        if (checkinTimelineMap[dStr] === undefined) checkinTimelineMap[dStr] = 0;
        checkinTimelineMap[dStr] += 1;
      }
    });

    const registrationTimeline = Object.keys(regTimelineMap).map(d => ({
      date: d,
      count: regTimelineMap[d]
    })).sort((a, b) => a.date.localeCompare(b.date));

    const checkInTimeline = Object.keys(checkinTimelineMap).map(d => ({
      date: d,
      count: checkinTimelineMap[d]
    })).sort((a, b) => a.date.localeCompare(b.date));

    res.json({
      event: {
        id: event._id ? event._id.toString() : event.id,
        title: event.title,
        description: event.description,
        location: event.location,
        category: event.category,
        capacity: event.capacity || 100,
        ticketPrice: event.ticketPrice || 0,
        image: event.image,
        date: event.date,
        createdAt: event.createdAt
      },
      totalRegistrations,
      totalCheckedIn,
      attendancePercentage,
      revenueGenerated,
      eventStatus,
      registrationTimeline,
      checkInTimeline
    });
  } catch (error) {
    console.error("Failed loading event analytics:", error);
    res.status(500).json({ message: "Unable to synthesize report metrics for requested event." });
  }
});

export default router;
