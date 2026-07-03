import { Router, Response, NextFunction } from "express";
import QRCode from "qrcode";
import { RegistrationModel, localRegistrationStore, IRegistration } from "../models/Registration.ts";
import { TicketModel, localTicketStore, ITicket } from "../models/Ticket.ts";
import { EventModel, localEventStore } from "../models/Event.ts";
import { UserModel, localUserStore } from "../models/User.ts";
import { verifyToken, requireRole, AuthenticatedRequest } from "../middleware/auth.ts";
import { getDbStatus } from "../config/db.ts";

const router = Router();

// ============================================
// 1. REGISTER FOR AN EVENT (POST /api/registrations/:eventId)
// Access: Attendee-Only
// ============================================
router.post("/:eventId", verifyToken, requireRole(["attendee"]), async (req: AuthenticatedRequest, res: Response): Promise<any> => {
  try {
    const { eventId } = req.params;
    const userId = req.user!.id;
    const dbStatus = getDbStatus();

    // A. FIND EVENT
    let event: any = null;
    if (!dbStatus.fallback) {
      event = await EventModel.findById(eventId);
    } else {
      event = localEventStore.find(e => e.id === eventId);
    }

    // Dynamic creation fallback if event was created on the client side in Firestore
    if (!event && req.body && req.body.title) {
      const { title, description, location, category, capacity, image, ticketPrice, date, organizerId } = req.body;
      const eventDate = new Date(date || Date.now());
      const eventCapacity = capacity ? parseInt(capacity, 10) : 100;
      const parsedPrice = ticketPrice !== undefined ? parseFloat(ticketPrice) : 0;

      if (!dbStatus.fallback) {
        event = await EventModel.create({
          _id: eventId,
          title,
          description,
          date: eventDate,
          location,
          category: category || "General",
          capacity: eventCapacity,
          image: image || "https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=800",
          ticketPrice: parsedPrice,
          organizerId: organizerId || "system",
          attendees: [],
          createdAt: new Date()
        });
      } else {
        event = {
          id: eventId,
          title,
          description,
          date: eventDate,
          location,
          category: category || "General",
          capacity: eventCapacity,
          image: image || "https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=800",
          ticketPrice: parsedPrice,
          organizerId: organizerId || "system",
          attendees: [],
          createdAt: new Date()
        };
        localEventStore.push(event);
      }
    }

    if (!event) {
      return res.status(404).json({ message: "The specified event could not be found." });
    }

    // B. VALIDATE DUPES
    let alreadyRegistered = false;
    if (!dbStatus.fallback) {
      const existing = await RegistrationModel.findOne({
        user: userId,
        event: eventId,
        registrationStatus: { $in: ["registered", "attended"] }
      });
      if (existing) alreadyRegistered = true;
    } else {
      alreadyRegistered = localRegistrationStore.some(
        r => r.user === userId && r.event === eventId && (r.registrationStatus === "registered" || r.registrationStatus === "attended")
      );
    }

    if (alreadyRegistered) {
      return res.status(400).json({ message: "You have already registered for this event!" });
    }

    // C. CAPACITY ENFORCEMENT
    const maxCapacity = event.capacity || event.maxAttendees || 100;
    const currentAttendeeCount = event.attendees ? event.attendees.length : 0;
    if (currentAttendeeCount >= maxCapacity) {
      return res.status(400).json({ message: "Unable to register: This event has reached its maximum capacity limit." });
    }

    // D. GENERATE UNIQUE ID and QR CODE
    // Deterministic ticket ID to be robust against server restarts and self-healing syncs
    const getDeterministicTicketId = (uId: string, eId: string) => {
      const str = `${uId}-${eId}`;
      let hash = 0;
      for (let i = 0; i < str.length; i++) {
        hash = (hash << 5) - hash + str.charCodeAt(i);
        hash |= 0;
      }
      const positiveHash = Math.abs(hash);
      const base36 = positiveHash.toString(36).toUpperCase();
      return "TKT-" + (base36 + "000000000").substring(0, 9);
    };
    const ticketId = getDeterministicTicketId(userId, eventId);
    const qrPayload = JSON.stringify({ ticketId, eventId, userId });
    const qrCodeBase64 = await QRCode.toDataURL(qrPayload);

    // E. PERSIST REGISTRATION AND TICKET
    let registration: any = null;
    let ticket: any = null;

    if (!dbStatus.fallback) {
      // Create Database Records
      registration = await RegistrationModel.create({
        user: userId,
        event: eventId,
        registrationDate: new Date(),
        registrationStatus: "registered",
        ticketId,
        qrCode: qrCodeBase64,
        createdAt: new Date()
      });

      ticket = await TicketModel.create({
        ticketId,
        user: userId,
        event: eventId,
        qrCode: qrCodeBase64,
        issueDate: new Date(),
        ticketStatus: "active"
      });

      // Update Event lists
      event.attendees.push(userId);
      await event.save();
    } else {
      // Sandbox Memory Persistence
      registration = {
        id: "reg-" + ticketId,
        user: userId,
        event: eventId,
        registrationDate: new Date(),
        registrationStatus: "registered" as const,
        ticketId,
        qrCode: qrCodeBase64,
        createdAt: new Date()
      };
      localRegistrationStore.push(registration);

      ticket = {
        id: "tkt-" + ticketId,
        ticketId,
        user: userId,
        event: eventId,
        qrCode: qrCodeBase64,
        issueDate: new Date(),
        ticketStatus: "active" as const
      };
      localTicketStore.push(ticket);

      if (!event.attendees) {
        event.attendees = [];
      }
      event.attendees.push(userId);
    }

    return res.status(201).json({
      message: "RSVP Confirmed! Your virtual entry pass has been generated.",
      registration,
      ticket
    });
  } catch (error) {
    console.error("Event registration API error:", error);
    return res.status(500).json({ message: "Failed to process the registration. Please try again." });
  }
});

// ============================================
// 2. CANCEL RSVP / REGISTRATION (DELETE /api/registrations/:eventId)
// Access: Attendee
// ============================================
router.delete("/:eventId", verifyToken, async (req: AuthenticatedRequest, res: Response): Promise<any> => {
  try {
    const { eventId } = req.params;
    const userId = req.user!.id;
    const dbStatus = getDbStatus();

    // A. FIND ACTIVE REGISTRATION
    let registration: any = null;
    let ticket: any = null;
    
    if (!dbStatus.fallback) {
      registration = await RegistrationModel.findOne({
        user: userId,
        event: eventId,
        registrationStatus: "registered"
      });
    } else {
      registration = localRegistrationStore.find(
        r => r.user === userId && r.event === eventId && r.registrationStatus === "registered"
      );
    }

    if (!registration) {
      return res.status(404).json({ message: "No active reservation found to cancel." });
    }

    const { ticketId } = registration;

    // B. UPDATE RECORD STATUSES
    if (!dbStatus.fallback) {
      // Update DB models
      registration.registrationStatus = "cancelled";
      await registration.save();

      ticket = await TicketModel.findOne({ ticketId });
      if (ticket) {
        ticket.ticketStatus = "cancelled";
        await ticket.save();
      }

      // Remove from Event Attendees array
      const event = await EventModel.findById(eventId);
      if (event) {
        event.attendees = event.attendees.filter(id => id !== userId);
        await event.save();
      }
    } else {
      // Save in local sandbox stores
      registration.registrationStatus = "cancelled";
      
      const localTicket = localTicketStore.find(t => t.ticketId === ticketId);
      if (localTicket) {
        localTicket.ticketStatus = "cancelled";
      }

      const event = localEventStore.find(e => e.id === eventId);
      if (event && event.attendees) {
        event.attendees = event.attendees.filter(id => id !== userId);
      }
    }

    return res.json({
      message: "Reservation successfully cancelled. Your entry pass has been invalidated.",
      ticketId
    });
  } catch (error) {
    console.error("Cancel routing registration error:", error);
    return res.status(500).json({ message: "Failed to request reservation removal." });
  }
});

// ============================================
// 3. GET CURRENT USER REGISTRATIONS (GET /api/registrations/my)
// Access: All Authenticated Users (typically Attendees)
// ============================================
router.get("/my", verifyToken, async (req: AuthenticatedRequest, res: Response): Promise<any> => {
  try {
    const userId = req.user!.id;
    const dbStatus = getDbStatus();

    let myRegistrations: any[] = [];
    let myTickets: any[] = [];

    if (!dbStatus.fallback) {
      myRegistrations = await RegistrationModel.find({ user: userId }).sort({ createdAt: -1 }).lean();
      myTickets = await TicketModel.find({ user: userId }).lean();
    } else {
      myRegistrations = localRegistrationStore.filter(r => r.user === userId)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      myTickets = localTicketStore.filter(t => t.user === userId);
    }

    // Hydrate each registration with event details for beautiful frontend rendering!
    const hydratedList = [];
    const seenTicketIds = new Set<string>();
    for (const reg of myRegistrations) {
      if (!reg.ticketId) continue;
      const tIdUpper = reg.ticketId.toUpperCase();
      if (seenTicketIds.has(tIdUpper)) {
        continue;
      }
      seenTicketIds.add(tIdUpper);

      let eventDetails: any = null;
      if (!dbStatus.fallback) {
        eventDetails = await EventModel.findById(reg.event).lean();
      } else {
        eventDetails = localEventStore.find(e => e.id === reg.event);
      }

      const correspondingTicket = myTickets.find(t => t.ticketId === reg.ticketId) || null;

      hydratedList.push({
        ...reg,
        eventDetails: eventDetails ? {
          id: eventDetails._id ? eventDetails._id.toString() : eventDetails.id,
          _id: eventDetails._id ? eventDetails._id.toString() : eventDetails.id,
          title: eventDetails.title,
          description: eventDetails.description,
          location: eventDetails.location,
          category: eventDetails.category,
          bannerImage: eventDetails.bannerImage || eventDetails.image,
          startDate: eventDetails.startDate || eventDetails.date,
          endDate: eventDetails.endDate || eventDetails.date,
          ticketPrice: eventDetails.ticketPrice || 0
        } : null,
        ticket: correspondingTicket
      });
    }

    return res.json({
      registrations: hydratedList
    });
  } catch (error) {
    console.error("Get personal registrations routing error:", error);
    return res.status(500).json({ message: "Failed to construct reservation history." });
  }
});

// ============================================
// 4. GET EVENT REGISTRATIONS (GET /api/registrations/event/:eventId)
// Access: Host / Authorized Organizer Only
// ============================================
router.get("/event/:eventId", verifyToken, requireRole(["organizer"]), async (req: AuthenticatedRequest, res: Response): Promise<any> => {
  try {
    const { eventId } = req.params;
    const organizerId = req.user!.id;
    const dbStatus = getDbStatus();

    // A. AUTHORISATION EXPLICIT VERIFICATION
    let event: any = null;
    if (!dbStatus.fallback) {
      event = await EventModel.findById(eventId);
    } else {
      event = localEventStore.find(e => e.id === eventId);
    }

    if (!event) {
      return res.status(404).json({ message: "The requested event was not found." });
    }

    if (event.organizerId !== organizerId) {
      return res.status(403).json({ message: "Access forbidden. You are not recorded as the Host for this event." });
    }

    // B. PULL ALL RELEVANT REGISTRATIONS
    let registrations: any[] = [];
    if (!dbStatus.fallback) {
      registrations = await RegistrationModel.find({ event: eventId, registrationStatus: { $ne: "cancelled" } }).sort({ createdAt: -1 }).lean();
    } else {
      registrations = localRegistrationStore.filter(r => r.event === eventId && r.registrationStatus !== "cancelled")
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }

    // C. HYDRATE WITH USER PROFILES FOR VISUALS OR TABLE FIELDS
    const hydratedList = [];
    const seenTicketIds = new Set<string>();
    for (const reg of registrations) {
      if (!reg.ticketId) continue;
      const tIdUpper = reg.ticketId.toUpperCase();
      if (seenTicketIds.has(tIdUpper)) {
        continue;
      }
      seenTicketIds.add(tIdUpper);

      let attendeeProfile: any = null;
      if (!dbStatus.fallback) {
        attendeeProfile = await UserModel.findById(reg.user).select("name email").lean();
      } else {
        attendeeProfile = localUserStore.find(u => u.id === reg.user);
      }

      hydratedList.push({
        ...reg,
        attendee: attendeeProfile ? {
          name: attendeeProfile.name,
          email: attendeeProfile.email
        } : {
          name: "Anonymous Guest",
          email: "guest@eventease.local"
        }
      });
    }

    return res.json({
      registrations: hydratedList,
      eventSummary: {
        title: event.title,
        attendeesEnrolled: event.attendees ? event.attendees.length : 0,
        maxCapacity: event.capacity || event.maxAttendees || 100
      }
    });
  } catch (error) {
    console.error("Get event registrations error:", error);
    return res.status(500).json({ message: "Failed to list roster registrations." });
  }
});

export default router;
