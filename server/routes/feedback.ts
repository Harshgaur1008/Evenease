import { Router, Response } from "express";
import { FeedbackModel, localFeedbackStore } from "../models/Feedback.ts";
import { EventModel, localEventStore } from "../models/Event.ts";
import { RegistrationModel, localRegistrationStore } from "../models/Registration.ts";
import { verifyToken, AuthenticatedRequest } from "../middleware/auth.ts";
import { getDbStatus } from "../config/db.ts";

const router = Router();

// ============================================
// 1. SUBMIT FEEDBACK (POST /api/feedback)
// ============================================
router.post("/", verifyToken, async (req: AuthenticatedRequest, res: Response): Promise<any> => {
  try {
    const userId = req.user!.id;
    const { eventId, rating, feedbackText } = req.body;

    if (!eventId) {
      return res.status(400).json({ message: "Event ID is required." });
    }

    const ratingNum = Number(rating);
    if (isNaN(ratingNum) || ratingNum < 1 || ratingNum > 5) {
      return res.status(400).json({ message: "Rating must be an integer between 1 and 5." });
    }

    if (!feedbackText || typeof feedbackText !== "string" || !feedbackText.trim()) {
      return res.status(400).json({ message: "Feedback comment text is required." });
    }

    const dbStatus = getDbStatus();

    // Find the event
    let event: any = null;
    if (!dbStatus.fallback) {
      event = await EventModel.findById(eventId);
    } else {
      event = localEventStore.find(e => e.id === eventId || e._id === eventId);
    }

    if (!event) {
      return res.status(404).json({ message: "Event not found." });
    }

    // Check if event is completed (completed status or past date)
    const isCompleted = event.status === "completed" || new Date(event.date) <= new Date();
    if (!isCompleted) {
      return res.status(400).json({ message: "Feedback is only allowed after the event has completed." });
    }

    // Check if user is registered for the event
    let registration: any = null;
    if (!dbStatus.fallback) {
      registration = await RegistrationModel.findOne({
        user: userId,
        event: eventId,
        registrationStatus: { $ne: "cancelled" }
      });
    } else {
      registration = localRegistrationStore.find(
        r => r.user === userId && r.event === eventId && r.registrationStatus !== "cancelled"
      );
    }

    if (!registration) {
      return res.status(403).json({ message: "Only registered attendees can submit feedback for this event." });
    }

    // Check if feedback already submitted by this user for this event
    let existingFeedback: any = null;
    if (!dbStatus.fallback) {
      existingFeedback = await FeedbackModel.findOne({ user: userId, event: eventId });
    } else {
      existingFeedback = localFeedbackStore.find(f => f.user === userId && f.event === eventId);
    }

    if (existingFeedback) {
      return res.status(400).json({ message: "You have already submitted feedback for this event." });
    }

    // Save feedback
    const createdAt = new Date();
    let feedback: any = null;

    if (!dbStatus.fallback) {
      feedback = await FeedbackModel.create({
        user: userId,
        event: eventId,
        rating: ratingNum,
        feedbackText: feedbackText.trim(),
        createdAt
      });
    } else {
      feedback = {
        id: `fb-${Date.now()}`,
        _id: `fb-${Date.now()}`,
        user: userId,
        event: eventId,
        rating: ratingNum,
        feedbackText: feedbackText.trim(),
        createdAt
      };
      localFeedbackStore.push(feedback);
    }

    return res.status(201).json({
      success: true,
      message: "Feedback submitted successfully. Thank you for your review!",
      feedback
    });
  } catch (error) {
    console.error("Error submitting feedback:", error);
    return res.status(500).json({ message: "An error occurred while submitting feedback." });
  }
});

// ============================================
// 2. GET FEEDBACKS FOR AN EVENT (GET /api/feedback/event/:eventId)
// ============================================
router.get("/event/:eventId", async (req, res: Response): Promise<any> => {
  try {
    const { eventId } = req.params;
    const dbStatus = getDbStatus();

    let feedbacks: any[] = [];
    if (!dbStatus.fallback) {
      feedbacks = await FeedbackModel.find({ event: eventId }).sort({ createdAt: -1 });
    } else {
      feedbacks = localFeedbackStore
        .filter(f => f.event === eventId)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    }

    return res.json({
      success: true,
      feedbacks
    });
  } catch (error) {
    console.error("Error fetching feedbacks for event:", error);
    return res.status(500).json({ message: "An error occurred while fetching feedbacks." });
  }
});

export default router;
