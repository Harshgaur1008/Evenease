import { Router, Response } from "express";
import { EventModel, localEventStore, ILocalEvent } from "../models/Event.ts";
import { TicketModel, localTicketStore } from "../models/Ticket.ts";
import { RegistrationModel, localRegistrationStore } from "../models/Registration.ts";
import QRCode from "qrcode";
import { verifyToken, requireRole, AuthenticatedRequest } from "../middleware/auth.ts";
import { getDbStatus } from "../config/db.ts";

const router = Router();

// 1. DISCOVER EVENTS (Public endpoint, support simple search and categories)
router.get("/", async (req, res): Promise<any> => {
  try {
    const { category, search } = req.query;
    const dbStatus = getDbStatus();

    let matchedEvents = [];

    if (!dbStatus.fallback) {
      // Fetch from MongoDB
      const query: any = {};
      
      if (category && category !== "all") {
        query.category = category;
      }
      
      if (search) {
        query.$or = [
          { title: { $regex: search, $options: "i" } },
          { description: { $regex: search, $options: "i" } },
          { location: { $regex: search, $options: "i" } }
        ];
      }

      matchedEvents = await EventModel.find(query).sort({ date: 1 });
    } else {
      // Filter from Sandbox Local Memory
      matchedEvents = [...localEventStore];

      if (category && category !== "all") {
        matchedEvents = matchedEvents.filter(e => e.category.toLowerCase() === (category as string).toLowerCase());
      }

      if (search) {
        const searchStr = (search as string).toLowerCase();
        matchedEvents = matchedEvents.filter(e => 
          e.title.toLowerCase().includes(searchStr) || 
          e.description.toLowerCase().includes(searchStr) ||
          e.location.toLowerCase().includes(searchStr)
        );
      }

      // Sort by soonest first
      matchedEvents.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    }

    return res.json({
      events: matchedEvents,
      databaseInfo: dbStatus
    });
  } catch (error) {
    console.error("Error fetching events:", error);
    return res.status(500).json({ message: "Unable to retrieve event directory." });
  }
});

// 1B. GET INDIVIDUAL EVENT (Public endpoint)
router.get("/:id", async (req, res): Promise<any> => {
  try {
    const { id } = req.params;
    const dbStatus = getDbStatus();

    let event: any = null;
    if (!dbStatus.fallback) {
      event = await EventModel.findById(id);
    } else {
      event = localEventStore.find(e => e.id === id || e._id === id);
    }

    if (!event) {
      return res.status(404).json({ message: "Event not found." });
    }

    return res.json({ success: true, event });
  } catch (error) {
    console.error("Error fetching individual event:", error);
    return res.status(500).json({ message: "Unable to retrieve event details." });
  }
});

// 2. CREATE EVENT (Organizer-Only Restricted Route)
router.post("/", verifyToken, requireRole(["organizer"]), async (req: AuthenticatedRequest, res): Promise<any> => {
  try {
    const { title, description, date, location, category, capacity, image } = req.body;
    
    if (!title || !description || !date || !location) {
      return res.status(400).json({ message: "Title, description, date, and location are required." });
    }

    const organizerId = req.user!.id;
    const dbStatus = getDbStatus();
    const eventDate = new Date(date);

    if (isNaN(eventDate.getTime())) {
      return res.status(400).json({ message: "Invalid date format." });
    }

    const eventCapacity = capacity ? parseInt(capacity, 10) : 100;
    if (isNaN(eventCapacity) || eventCapacity <= 0) {
      return res.status(400).json({ message: "Capacity must be a positive integer." });
    }

    if (!dbStatus.fallback) {
      // Post to MongoDB Atlas
      const newEvent = await EventModel.create({
        title,
        description,
        date: eventDate,
        location,
        category: category || "General",
        capacity: eventCapacity,
        image: image || "https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=800",
        organizerId,
        attendees: [],
        createdAt: new Date()
      });

      return res.status(201).json({
        message: "Event successfully scheduled!",
        event: newEvent
      });
    } else {
      // Save to Sandbox Memory Cache
      const newId = "evt-" + Math.random().toString(36).substr(2, 9);
      const mockEvent: ILocalEvent = {
        id: newId,
        title,
        description,
        date: eventDate,
        location,
        category: category || "General",
        capacity: eventCapacity,
        image: image || "https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=800",
        organizerId,
        attendees: [],
        createdAt: new Date()
      };

      localEventStore.push(mockEvent);

      return res.status(201).json({
        message: "Event scheduled (Sandbox Mode) successfully!",
        event: mockEvent
      });
    }
  } catch (error) {
    console.error("Error creating event:", error);
    return res.status(500).json({ message: "Failed to publish and distribute event details." });
  }
});

// 2B. SYNC EVENT (Synchronize Firestore created event to Express back-end)
router.post("/:id/sync", verifyToken, async (req: AuthenticatedRequest, res): Promise<any> => {
  try {
    const eventId = req.params.id;
    const { title, description, date, location, category, capacity, image, ticketPrice, organizerId, status, attendees } = req.body;

    if (!title || !date || !location) {
      return res.status(400).json({ message: "Title, date, and location are required properties." });
    }

    const dbStatus = getDbStatus();
    const eventDate = new Date(date);
    const eventCapacity = capacity ? parseInt(capacity, 10) : 100;
    const priceVal = ticketPrice !== undefined ? parseFloat(ticketPrice) : 0;
    const targetAttendees = attendees || [];

    // Process attendee tickets/registrations self-healing
    for (const attendeeId of targetAttendees) {
      if (!attendeeId) continue;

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

      const ticketId = getDeterministicTicketId(attendeeId, eventId);

      if (!dbStatus.fallback) {
        let ticket = await TicketModel.findOne({ ticketId });
        if (!ticket) {
          const qrPayload = JSON.stringify({ ticketId, eventId, userId: attendeeId });
          const qrCodeBase64 = await QRCode.toDataURL(qrPayload).catch(() => "Auto-healed");

          await TicketModel.create({
            ticketId,
            user: attendeeId,
            event: eventId,
            qrCode: qrCodeBase64,
            issueDate: new Date(),
            ticketStatus: "active"
          });
        }

        let registration = await RegistrationModel.findOne({ ticketId });
        if (!registration) {
          const qrPayload = JSON.stringify({ ticketId, eventId, userId: attendeeId });
          const qrCodeBase64 = await QRCode.toDataURL(qrPayload).catch(() => "Auto-healed");

          await RegistrationModel.create({
            user: attendeeId,
            event: eventId,
            registrationDate: new Date(),
            registrationStatus: "registered",
            ticketId,
            qrCode: qrCodeBase64,
            createdAt: new Date()
          });
        }
      } else {
        let ticket = localTicketStore.find(t => t.ticketId === ticketId);
        if (!ticket) {
          const qrPayload = JSON.stringify({ ticketId, eventId, userId: attendeeId });
          const qrCodeBase64 = await QRCode.toDataURL(qrPayload).catch(() => "Auto-healed");

          ticket = {
            id: "tkt-" + ticketId,
            ticketId,
            user: attendeeId,
            event: eventId,
            qrCode: qrCodeBase64,
            issueDate: new Date(),
            ticketStatus: "active" as const
          };
          localTicketStore.push(ticket);
        }

        let registration = localRegistrationStore.find(r => r.ticketId === ticketId);
        if (!registration) {
          const qrPayload = JSON.stringify({ ticketId, eventId, userId: attendeeId });
          const qrCodeBase64 = await QRCode.toDataURL(qrPayload).catch(() => "Auto-healed");

          registration = {
            id: "reg-" + ticketId,
            user: attendeeId,
            event: eventId,
            registrationDate: new Date(),
            registrationStatus: "registered" as const,
            ticketId,
            qrCode: qrCodeBase64,
            createdAt: new Date()
          };
          localRegistrationStore.push(registration);
        }
      }
    }

    if (!dbStatus.fallback) {
      let event = await EventModel.findById(eventId);
      if (event) {
        event.title = title;
        event.description = description || event.description;
        event.date = eventDate;
        event.location = location;
        event.category = category || event.category;
        event.capacity = eventCapacity;
        event.image = image || event.image;
        event.ticketPrice = priceVal;
        event.attendees = targetAttendees;
        if (organizerId) event.organizerId = organizerId;
        if (status) event.status = status;
        await event.save();
      } else {
        event = await EventModel.create({
          _id: eventId,
          title,
          description: description || "No description provided.",
          date: eventDate,
          location,
          category: category || "General",
          capacity: eventCapacity,
          image: image || "https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=800",
          ticketPrice: priceVal,
          status: status || "published",
          organizerId: organizerId || req.user!.id,
          attendees: targetAttendees,
          createdAt: new Date()
        });
      }
      return res.json({ message: "Event synced successfully.", event });
    } else {
      let eventIndex = localEventStore.findIndex(e => e.id === eventId);
      const syncedEvent: ILocalEvent = {
        id: eventId,
        title,
        description: description || "No description provided.",
        date: eventDate,
        location,
        category: category || "General",
        capacity: eventCapacity,
        image: image || "https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=800",
        ticketPrice: priceVal,
        status: status || "published",
        organizerId: organizerId || req.user!.id,
        attendees: targetAttendees,
        createdAt: new Date()
      };

      if (eventIndex !== -1) {
        localEventStore[eventIndex] = syncedEvent;
      } else {
        localEventStore.push(syncedEvent);
      }
      return res.json({ message: "Event synced in Sandbox successfully.", event: syncedEvent });
    }
  } catch (error) {
    console.error("Error syncing event:", error);
    return res.status(500).json({ message: "Failed to sync event." });
  }
});

// 3. REGISTER FOR EVENT (Attendee-Only Restricted Route)
router.post("/:id/register", verifyToken, requireRole(["attendee"]), async (req: AuthenticatedRequest, res): Promise<any> => {
  try {
    const eventId = req.params.id;
    const attendeeId = req.user!.id;
    const dbStatus = getDbStatus();

    if (!dbStatus.fallback) {
      // MongoDB registration
      const event = await EventModel.findById(eventId);
      if (!event) {
        return res.status(404).json({ message: "The specified event could not be found." });
      }

      if (event.attendees.includes(attendeeId)) {
        return res.status(400).json({ message: "You have already registered for this event!" });
      }

      if (event.capacity && event.attendees.length >= event.capacity) {
        return res.status(400).json({ message: "This event is currently fully booked (reached maximum capacity)." });
      }

      event.attendees.push(attendeeId);
      await event.save();

      return res.json({
        message: "Congratulations! You have successfully registered for this event.",
        event
      });
    } else {
      // Sandbox memory registration
      const event = localEventStore.find(e => e.id === eventId);
      if (!event) {
        return res.status(404).json({ message: "The specified event could not be found." });
      }

      if (event.attendees.includes(attendeeId)) {
        return res.status(400).json({ message: "You have already registered for this event!" });
      }

      if (event.capacity && event.attendees.length >= event.capacity) {
        return res.status(400).json({ message: "This event is currently fully booked (reached maximum capacity)." });
      }

      event.attendees.push(attendeeId);
      
      return res.json({
        message: "Congratulations! Registered successfully (Sandbox Memory updated).",
        event
      });
    }
  } catch (error) {
    console.error("Error registering for event:", error);
    return res.status(500).json({ message: "Could not finalize registration request." });
  }
});

// 4. CANCEL ATTENDANCE/RSVP (Attendee Route)
router.post("/:id/cancel", verifyToken, requireRole(["attendee"]), async (req: AuthenticatedRequest, res): Promise<any> => {
  try {
    const eventId = req.params.id;
    const attendeeId = req.user!.id;
    const dbStatus = getDbStatus();

    if (!dbStatus.fallback) {
      const event = await EventModel.findById(eventId);
      if (!event) {
        return res.status(404).json({ message: "Event not found." });
      }

      event.attendees = event.attendees.filter(id => id !== attendeeId);
      await event.save();

      return res.json({
        message: "Registration successfully cancelled.",
        event
      });
    } else {
      const event = localEventStore.find(e => e.id === eventId);
      if (!event) {
        return res.status(404).json({ message: "Event not found." });
      }

      event.attendees = event.attendees.filter(id => id !== attendeeId);
      return res.json({
        message: "Registration successfully cancelled (Sandbox).",
        event
      });
    }
  } catch (error) {
    console.error("Cancel register error:", error);
    return res.status(500).json({ message: "Could not cancel event registration." });
  }
});

// 5. DELETE EVENT (Organizer Route)
router.delete("/:id", verifyToken, requireRole(["organizer"]), async (req: AuthenticatedRequest, res): Promise<any> => {
  try {
    const eventId = req.params.id;
    const organizerId = req.user!.id;
    const dbStatus = getDbStatus();

    if (!dbStatus.fallback) {
      const event = await EventModel.findById(eventId);
      if (!event) {
        return res.status(404).json({ message: "Event not found." });
      }

      if (event.organizerId !== organizerId) {
        return res.status(403).json({ message: "Unauthorized. You did not create this event." });
      }

      await EventModel.findByIdAndDelete(eventId);
      return res.json({ message: "Event successfully cancelled and removed from schedule." });
    } else {
      const index = localEventStore.findIndex(e => e.id === eventId);
      if (index === -1) {
        return res.status(404).json({ message: "Event not found." });
      }

      const event = localEventStore[index];
      if (event.organizerId !== organizerId) {
        return res.status(403).json({ message: "Unauthorized. You did not create this event." });
      }

      localEventStore.splice(index, 1);
      return res.json({ message: "Event successfully removed (Sandbox)." });
    }
  } catch (error) {
    console.error("Delete event error:", error);
    return res.status(500).json({ message: "Failed to remove event." });
  }
});

export default router;
