import { Router, Response } from "express";
import { TicketModel, localTicketStore } from "../models/Ticket.ts";
import { RegistrationModel, localRegistrationStore } from "../models/Registration.ts";
import { EventModel, localEventStore } from "../models/Event.ts";
import { verifyToken, requireRole, AuthenticatedRequest } from "../middleware/auth.ts";
import { getDbStatus } from "../config/db.ts";

const router = Router();

// ============================================
// 1. PERFORM CHECK-IN / SCAN ENTRY (POST /api/checkin/:ticketId)
// Access: Organizer-Only
// ============================================
router.post("/:ticketId", verifyToken, requireRole(["organizer"]), async (req: AuthenticatedRequest, res: Response): Promise<any> => {
  try {
    const { ticketId } = req.params;
    const organizerId = req.user!.id;
    const dbStatus = getDbStatus();

    // 1. Safe URL decoding
    let targetTicketId = ticketId.trim();
    try {
      targetTicketId = decodeURIComponent(targetTicketId).trim();
    } catch (e) {
      // ignore decoding error
    }

    // 2. Extract ticketId from nested JSON if applicable
    if (targetTicketId.startsWith("{") && targetTicketId.endsWith("}")) {
      try {
        const parsed = JSON.parse(targetTicketId);
        const foundKey = Object.keys(parsed).find(k => k.toLowerCase() === "ticketid");
        if (foundKey && parsed[foundKey]) {
          targetTicketId = String(parsed[foundKey]).trim();
        }
      } catch (e) {
        // Fallback
      }
    }

    // 3. Strip outer quotes (single, double)
    while ((targetTicketId.startsWith('"') && targetTicketId.endsWith('"')) ||
           (targetTicketId.startsWith("'") && targetTicketId.endsWith("'"))) {
      targetTicketId = targetTicketId.slice(1, -1).trim();
    }

    // 4. Extract standard TKT-XXXX pattern with regex
    const match = targetTicketId.match(/TKT-[A-Z0-9]+/i);
    if (match) {
      targetTicketId = match[0];
    }

    // 5. Gather all possible query candidates to be 100% resilient
    const cleanId = targetTicketId.trim();
    const cleanUpper = cleanId.toUpperCase();
    const cleanLower = cleanId.toLowerCase();
    
    // If it doesn't start with "TKT-", prepare prefixed variations
    const withTktUpper = cleanUpper.startsWith("TKT-") ? cleanUpper : `TKT-${cleanUpper}`;
    const withTktLower = cleanLower.startsWith("tkt-") ? cleanLower : `tkt-${cleanLower}`;
    const withTktOrig = cleanId.toUpperCase().startsWith("TKT-") ? cleanId : `TKT-${cleanId}`;

    // If it starts with "TKT-", prepare non-prefixed variations as well
    const strippedTkt = cleanId.replace(/^TKT-/i, "");
    const strippedTktUpper = strippedTkt.toUpperCase();
    const strippedTktLower = strippedTkt.toLowerCase();

    const candidates = Array.from(new Set([
      cleanId,
      cleanUpper,
      cleanLower,
      withTktUpper,
      withTktLower,
      withTktOrig,
      strippedTkt,
      strippedTktUpper,
      strippedTktLower
    ])).filter(Boolean);

    // A. FIND TICKET
    let ticket: any = null;
    if (!dbStatus.fallback) {
      ticket = await TicketModel.findOne({
        ticketId: { $in: candidates }
      });
    } else {
      ticket = localTicketStore.find(t => 
        candidates.includes(t.ticketId) ||
        candidates.includes(t.ticketId.toUpperCase()) ||
        candidates.includes(t.ticketId.toLowerCase())
      );
    }

    if (!ticket) {
      // Check if we can heal/recreate it using rawPayload (if scanned QR code contains full JSON)
      const { rawPayload } = req.body || {};
      if (rawPayload) {
        let parsedPayload: any = null;
        try {
          const decodedPayload = decodeURIComponent(rawPayload).trim();
          if (decodedPayload.startsWith("{") && decodedPayload.endsWith("}")) {
            parsedPayload = JSON.parse(decodedPayload);
          }
        } catch (e) {
          // ignore
        }

        if (parsedPayload && parsedPayload.ticketId && parsedPayload.eventId && parsedPayload.userId) {
          const { ticketId: newTktId, eventId: newEvtId, userId: newUsrId } = parsedPayload;
          if (candidates.includes(newTktId) || candidates.includes(newTktId.toUpperCase()) || candidates.includes(newTktId.toLowerCase())) {
            const qrCodeBase64 = "Auto-recreated";

            if (!dbStatus.fallback) {
              ticket = await TicketModel.create({
                ticketId: newTktId,
                user: newUsrId,
                event: newEvtId,
                qrCode: qrCodeBase64,
                issueDate: new Date(),
                ticketStatus: "active"
              });

              let registration = await RegistrationModel.findOne({ ticketId: newTktId });
              if (!registration) {
                await RegistrationModel.create({
                  user: newUsrId,
                  event: newEvtId,
                  registrationDate: new Date(),
                  registrationStatus: "registered",
                  ticketId: newTktId,
                  qrCode: qrCodeBase64,
                  createdAt: new Date()
                });
              }
            } else {
              ticket = {
                id: "tkt-" + newTktId,
                ticketId: newTktId,
                user: newUsrId,
                event: newEvtId,
                qrCode: qrCodeBase64,
                issueDate: new Date(),
                ticketStatus: "active" as const
              };
              localTicketStore.push(ticket);

              let registration = localRegistrationStore.find(r => r.ticketId === newTktId);
              if (!registration) {
                registration = {
                  id: "reg-" + newTktId,
                  user: newUsrId,
                  event: newEvtId,
                  registrationDate: new Date(),
                  registrationStatus: "registered" as const,
                  ticketId: newTktId,
                  qrCode: qrCodeBase64,
                  createdAt: new Date()
                };
                localRegistrationStore.push(registration);
              }
            }
          }
        }
      }
    }

    if (!ticket) {
      return res.status(404).json({ message: "Invalid pass: This Ticket ID does not exist in our systems." });
    }

    // B. FIND RELEVANT EVENT TO SECURE PERMISSIONS
    let event: any = null;
    if (!dbStatus.fallback) {
      event = await EventModel.findById(ticket.event);
    } else {
      event = localEventStore.find(e => e.id === ticket.event);
    }

    if (!event) {
      return res.status(404).json({ message: "Error: The associated event for this ticket no longer exists." });
    }

    // C. AUTHORIZE: IS CALLER THE ACTUAL HOST?
    if (event.organizerId !== organizerId) {
      return res.status(403).json({ message: "Access denied. Only the coordinator of this event can scanner check-in users." });
    }

    // D. SECURE STATUS CHECKS (Cancelled/Double Scan checks)
    if (ticket.ticketStatus === "cancelled") {
      return res.status(400).json({ message: "Rejected pass: This reservation ticket was previously cancelled by the guest." });
    }

    if (ticket.ticketStatus === "used") {
      return res.status(400).json({
        message: "Duplicate scan rejected: Checked-In already. This ticket has already been processed.",
        checkedInAt: ticket.checkInTime || ticket.updatedAt || new Date()
      });
    }

    // E. COMMIT PASS CHECK-IN STATE
    const checkInTime = new Date();

    if (!dbStatus.fallback) {
      // Update Database Ticket
      ticket.ticketStatus = "used";
      ticket.checkInTime = checkInTime;
      await ticket.save();

      // Update Database Registration
      const registration = await RegistrationModel.findOne({
        ticketId: { $in: candidates }
      });
      if (registration) {
        registration.registrationStatus = "attended";
        registration.checkInTime = checkInTime;
        await registration.save();
      }
    } else {
      // Sandbox Memory Update
      ticket.ticketStatus = "used";
      ticket.checkInTime = checkInTime;

      const registration = localRegistrationStore.find(r =>
        candidates.includes(r.ticketId) ||
        candidates.includes(r.ticketId.toUpperCase()) ||
        candidates.includes(r.ticketId.toLowerCase())
      );
      if (registration) {
        registration.registrationStatus = "attended";
        registration.checkInTime = checkInTime;
      }
    }

    return res.json({
      success: true,
      message: "Check-in succeeded! Guest access granted.",
      entryTime: checkInTime,
      ticketDetails: {
        ticketId: ticket.ticketId,
        user: ticket.user,
        event: ticket.event,
        status: "used"
      }
    });
  } catch (error) {
    console.error("Check-in scan transaction error:", error);
    return res.status(500).json({ message: "An error occurred while validating pass check-in." });
  }
});

export default router;
