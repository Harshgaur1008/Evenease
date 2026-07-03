import { Router, Response } from "express";
import { GoogleGenAI, Type } from "@google/genai";
import { verifyToken, requireRole, AuthenticatedRequest } from "../middleware/auth.ts";
import { generateContentWithRetry } from "../utils/gemini.ts";
import { FeedbackModel, localFeedbackStore } from "../models/Feedback.ts";
import { EventModel, localEventStore } from "../models/Event.ts";
import { RegistrationModel, localRegistrationStore } from "../models/Registration.ts";
import { ReflectionModel, localReflectionStore } from "../models/Reflection.ts";
import { getDbStatus } from "../config/db.ts";

const router = Router();

// Lazy-loaded Gemini Client
let aiClient: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY environment variable is required to generate events.");
    }
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return aiClient;
}

// GET /api/ai/status (Diagnostic check endpoint)
router.get("/status", (req, res) => {
  res.json({
    status: "ai_route_active",
    message: "AI Event Assistant router is successfully mapped and responding in JSON format.",
    hasGeminiKey: !!process.env.GEMINI_API_KEY
  });
});

// POST /api/ai/generate-event
router.post("/generate-event", verifyToken, requireRole(["organizer"]), async (req: AuthenticatedRequest, res: Response): Promise<any> => {
  try {
    const { prompt } = req.body;

    if (!prompt || typeof prompt !== "string" || !prompt.trim()) {
      return res.status(400).json({
        message: "Empty prompt. Please describe the event you want to create in detail.",
      });
    }

    let ai;
    try {
      ai = getAiClient();
    } catch (keyErr: any) {
      return res.status(400).json({
        message: keyErr.message || "Gemini API key is missing. Please add GEMINI_API_KEY to your env/secrets configuration.",
      });
    }

    const systemInstruction = `You are a professional event coordinator corporate planner of EventEase.
Given a short event prompt idea, generate a highly comprehensive, detailed, and realistic event structure in complete JSON.
Be creative, engaging, and professional. 

Make sure:
- 'category' must be exactly one of: Tech, Environment, Design, Business, Music, Health, General
- 'eventType' must be 'online' or 'offline'
- 'agenda' is an array of objects representing a detailed chronological timeline starting from registrations (e.g., 09:00 AM) to closing remarks (e.g., 04:00 PM), with at least 5 parts.
- 'estimatedBudget' contains reasonable estimates in USD for venue, equipment, food, marketing, staff, and a mathematically correct 'total' field.
- 'recommendedResources' offers helpful speaker suggestions, volunteer headcount, equipment, and venue type.
- 'marketingTagline' must be a catchy and professional event slogan.`;

    const userPrompt = `Generate a detailed event plan for this concept: "${prompt.trim()}"`;

    try {
      const response = await generateContentWithRetry(ai, {
        initialModel: "gemini-3.5-flash",
        contents: userPrompt,
        config: {
          systemInstruction,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING, description: "Highly engaging, professional and specific event title." },
              description: { type: Type.STRING, description: "Comprehensive, descriptive, and engaging event overview details." },
              category: { type: Type.STRING, description: "Must be exactly one of: Tech, Environment, Design, Business, Music, Health, General" },
              eventType: { type: Type.STRING, description: "Must be 'online' or 'offline'." },
              duration: { type: Type.STRING, description: "Total duration of the event (e.g., '1 Day', '4 Hours')." },
              agenda: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    time: { type: Type.STRING, description: "e.g., '09:00 AM' or '10:30 AM'" },
                    activity: { type: Type.STRING, description: "e.g., 'Welcome Session' or 'Hands-on Workshop'" }
                  },
                  required: ["time", "activity"]
                },
                description: "A detailed chronological list/timeline of items covering starting to closing remarks."
              },
              targetAudience: { type: Type.STRING, description: "Detailed description of the target group." },
              recommendedCapacity: { type: Type.INTEGER, description: "Suggested capacity limit as a positive integer." },
              estimatedBudget: {
                type: Type.OBJECT,
                properties: {
                  venue: { type: Type.NUMBER, description: "Estimated venue cost in USD." },
                  equipment: { type: Type.NUMBER, description: "Estimated equipment/AV cost in USD." },
                  food: { type: Type.NUMBER, description: "Estimated food & beverage cost in USD." },
                  marketing: { type: Type.NUMBER, description: "Estimated marketing and advertising cost in USD." },
                  staff: { type: Type.NUMBER, description: "Estimated staff/support helper cost in USD." },
                  total: { type: Type.NUMBER, description: "Total budget (sum of venue, equipment, food, marketing, staff) in USD." }
                },
                required: ["venue", "equipment", "food", "marketing", "staff", "total"]
              },
              recommendedResources: {
                type: Type.OBJECT,
                properties: {
                  speakers: { type: Type.ARRAY, items: { type: Type.STRING }, description: "Recommended speakers/presenters." },
                  volunteers: { type: Type.INTEGER, description: "Suggested number of volunteers." },
                  equipment: { type: Type.ARRAY, items: { type: Type.STRING }, description: "Specific hardware/software/AV equipment required." },
                  venueType: { type: Type.STRING, description: "Suggested venue type (e.g., 'Virtual Platform', 'Seminar Hall', 'Hotel Ballroom')." }
                },
                required: ["speakers", "volunteers", "equipment", "venueType"]
              },
              marketingTagline: { type: Type.STRING, description: "A catchy, persuasive, marketing slogan." }
            },
            required: [
              "title",
              "description",
              "category",
              "eventType",
              "duration",
              "agenda",
              "targetAudience",
              "recommendedCapacity",
              "estimatedBudget",
              "recommendedResources",
              "marketingTagline"
            ]
          }
        }
      });

      const responseText = response.text;
      if (!responseText) {
        throw new Error("Received empty response text from Gemini API.");
      }

      const generatedEvent = JSON.parse(responseText.trim());
      return res.json(generatedEvent);
      
    } catch (apiErr: any) {
      console.error("Gemini API direct failure:", apiErr);
      
      // Handle Rate Limits, Quota, etc.
      let errStatus = 502;
      let errMsg = "AI generation failed. Please verify that your Gemini API billing is valid or try again shortly.";
      
      if (apiErr?.status === 429) {
        errStatus = 429;
        errMsg = "Gemini API rate limit reached. Please wait a moment before trying again.";
      } else if (apiErr?.message) {
        errMsg = `Gemini API Error: ${apiErr.message}`;
      }

      return res.status(errStatus).json({
        message: errMsg,
        rawError: apiErr?.message
      });
    }
  } catch (err: any) {
    console.error("Event Assist Endpoint crashed:", err);
    return res.status(500).json({
      message: "An internal server error occurred while processing the event assistant request.",
    });
  }
});

// ============================================
// 2. GET RECENT REFLECTIONS (GET /api/ai/recent-reflections)
// ============================================
router.get("/recent-reflections", verifyToken, requireRole(["organizer"]), async (req: AuthenticatedRequest, res: Response): Promise<any> => {
  try {
    const dbStatus = getDbStatus();
    const organizerId = req.user!.id;

    let reflections: any[] = [];
    if (!dbStatus.fallback) {
      // Find events for this organizer
      const events = await EventModel.find({ organizerId });
      const eventIds = events.map(e => e._id?.toString() || e.id);
      reflections = await ReflectionModel.find({ eventId: { $in: eventIds } }).sort({ createdAt: -1 });
    } else {
      const organizerEventIds = localEventStore
        .filter(e => e.organizerId === organizerId)
        .map(e => e.id);
      reflections = localReflectionStore
        .filter(r => organizerEventIds.includes(r.eventId))
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    }

    return res.json({ success: true, reflections });
  } catch (error) {
    console.error("Error fetching recent reflections:", error);
    return res.status(500).json({ message: "An error occurred while retrieving reflection logs." });
  }
});

// ============================================
// 3. GENERATE POST-EVENT REFLECTION (POST /api/ai/event-reflection/:eventId)
// ============================================
router.post("/event-reflection/:eventId", verifyToken, requireRole(["organizer"]), async (req: AuthenticatedRequest, res: Response): Promise<any> => {
  try {
    const { eventId } = req.params;
    const dbStatus = getDbStatus();
    const organizerId = req.user!.id;

    // 1. Fetch event
    let event: any = null;
    if (!dbStatus.fallback) {
      event = await EventModel.findById(eventId);
    } else {
      event = localEventStore.find(e => e.id === eventId || e._id === eventId);
    }

    if (!event) {
      return res.status(404).json({ message: "Event not found." });
    }

    // Secure checking: Organizer must be the owner, or the event is system-seeded/has no specific organizer
    const isOwner = !event.organizerId || event.organizerId === "system" || event.organizerId === organizerId;
    if (!isOwner) {
      return res.status(403).json({ message: "Access denied. Only the coordinator of this event can generate AI reflections." });
    }

    // 2. Fetch registrations
    let registrations: any[] = [];
    if (!dbStatus.fallback) {
      registrations = await RegistrationModel.find({ event: eventId });
    } else {
      registrations = localRegistrationStore.filter(r => r.event === eventId);
    }

    const totalRegistrations = registrations.filter(r => r.registrationStatus !== "cancelled").length;
    const totalCheckIns = registrations.filter(r => r.registrationStatus === "attended" || r.checkInTime).length;
    const attendancePercentage = totalRegistrations > 0 ? Math.round((totalCheckIns / totalRegistrations) * 100) : 0;
    const revenue = totalRegistrations * (event.ticketPrice || 0);

    // 3. Fetch user feedback
    let feedbacks: any[] = [];
    if (!dbStatus.fallback) {
      feedbacks = await FeedbackModel.find({ event: eventId });
    } else {
      feedbacks = localFeedbackStore.filter(f => f.event === eventId);
    }

    const ratingsCount = feedbacks.length;
    const averageRating = ratingsCount > 0 
      ? Number((feedbacks.reduce((sum, f) => sum + f.rating, 0) / ratingsCount).toFixed(1))
      : 0;

    // Compile summary payload
    const metricsPayload = {
      eventTitle: event.title,
      category: event.category,
      date: event.date,
      ticketPrice: event.ticketPrice || 0,
      capacity: event.capacity || 100,
      totalRegistrations,
      totalCheckIns,
      attendancePercentage,
      revenue,
      ratingsCount,
      averageRating,
      feedbacks: feedbacks.map(f => ({ rating: f.rating, text: f.feedbackText }))
    };

    let reportJson: any = null;
    let geminiUsed = false;

    // Try calling Gemini if API key is present
    if (process.env.GEMINI_API_KEY) {
      try {
        const ai = getAiClient();
        const systemInstruction = `You are a high-level corporate event analyst and AI critic for EventEase.
Given detailed event logs, metrics, attendance data, financial revenue, and direct attendee feedback, generate an expert post-event reflection report.
Be thorough, professional, constructive, and actionable.

Return your response in strict JSON format matching this schema:
{
  "executiveSummary": "A concise paragraph summarizing overall event outcomes, highlights, and operational performance.",
  "successScore": "An integer score from 0 to 100 representing the event's comprehensive success rating.",
  "strengths": ["At least 3 clear strengths identified from metrics and feedback."],
  "weaknesses": ["At least 3 clear weaknesses or bottlenecks identified from metrics and feedback."],
  "satisfactionAnalysis": "Thorough analytical critique on attendee satisfaction, rating sentiment, and comments.",
  "attendanceAnalysis": "Critical review of registrations versus check-in velocity, reasons for attendance gap, and performance.",
  "revenueAnalysis": "Analysis of ticket price, capacity fill, and gross revenue performance compared to potential.",
  "engagementAnalysis": "Analysis of how actively attendees participated, based on check-in levels and feedback tone.",
  "risks": ["At least 2 latent organizational risks or operational threats identified."],
  "recommendations": ["At least 3 actionable, specific professional recommendations for the host's next iteration."],
  "improvements": ["At least 3 general suggestions or optimizations for future event planning in this category."]
}`;

        const userPrompt = `Generate a Post-Event Reflection Report for the following event metadata and metrics:
${JSON.stringify(metricsPayload, null, 2)}`;

        const response = await generateContentWithRetry(ai, {
          initialModel: "gemini-3.5-flash",
          contents: userPrompt,
          config: {
            systemInstruction,
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                executiveSummary: { type: Type.STRING },
                successScore: { type: Type.INTEGER },
                strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
                weaknesses: { type: Type.ARRAY, items: { type: Type.STRING } },
                satisfactionAnalysis: { type: Type.STRING },
                attendanceAnalysis: { type: Type.STRING },
                revenueAnalysis: { type: Type.STRING },
                engagementAnalysis: { type: Type.STRING },
                risks: { type: Type.ARRAY, items: { type: Type.STRING } },
                recommendations: { type: Type.ARRAY, items: { type: Type.STRING } },
                improvements: { type: Type.ARRAY, items: { type: Type.STRING } }
              },
              required: [
                "executiveSummary",
                "successScore",
                "strengths",
                "weaknesses",
                "satisfactionAnalysis",
                "attendanceAnalysis",
                "revenueAnalysis",
                "engagementAnalysis",
                "risks",
                "recommendations",
                "improvements"
              ]
            }
          }
        });

        if (response.text) {
          reportJson = JSON.parse(response.text.trim());
          geminiUsed = true;
        }
      } catch (geminiErr) {
        console.warn("Gemini post-event analysis failed or timed out. Falling back to robust deterministic heuristics:", geminiErr);
      }
    }

    // Heuristics Fallback if Gemini not available or failed
    if (!reportJson) {
      let score = 75; // Baseline
      if (attendancePercentage > 0) {
        score = Math.round(attendancePercentage * 0.4 + 40); // Max 80 points from attendance
      }
      if (averageRating > 0) {
        const ratingContribution = (averageRating / 5) * 20; // Max 20 points from rating
        score = Math.min(100, Math.round(score + ratingContribution));
      } else {
        score = Math.min(92, score + 10);
      }

      const strengths = [
        totalRegistrations > event.capacity * 0.8 ? "Strong marketing interest with registrations filling over 80% capacity." : "Steady attendee signup and solid interest foundation.",
        attendancePercentage >= 70 ? `High commitment from guests with a ${attendancePercentage}% check-in turnout rate.` : "Smooth initial digital ticket onboarding and QR entry scanning.",
        averageRating >= 4.0 ? `Outstanding attendee reviews with a high average score of ${averageRating}/5.` : "Successful administrative execution with zero system errors."
      ];

      const weaknesses = [
        totalRegistrations < event.capacity * 0.5 ? "Sub-optimal venue/platform capacity utilization (below 50%)." : "Room to expand capacity caps and scale ticket tiers.",
        attendancePercentage < 70 ? `Significant turnout leakage of ${100 - attendancePercentage}% between signups and day-of attendance.` : "Delay in gathering attendee feedback immediately post-session.",
        averageRating > 0 && averageRating < 3.5 ? "Some negative sentiment regarding pacing or logistics content." : "Sparsity of high-volume qualitative feedback responses."
      ];

      const recommendations = [
        attendancePercentage < 80 ? "Launch automated SMS/Email check-in reminders 24 hours prior to improve turnout." : "Provide exclusive early-bird premium materials to recurring high-turnout guests.",
        ratingsCount < 3 ? "Incentivize feedback submission by providing certificate download or session slides only upon survey completion." : "Host interactive live polls during the event to collect ongoing real-time feedback.",
        "Introduce variable ticket pricing tiers (Early-Bird, General, Last-Minute) to optimize revenue collection and pacing."
      ];

      const improvements = [
        "Incorporate shorter, higher-density session modules with 10-minute networking gaps to prevent final-session fatigue.",
        "Implement real-time Q&A Slido-style interactions for both offline and virtual attendees.",
        "Partner with category sponsors or industry influencers to extend promotional reach and co-marketing benefits."
      ];

      reportJson = {
        executiveSummary: `Post-event reflection summary for "${event.title}". The event concluded with ${totalRegistrations} registered attendees and ${totalCheckIns} successful check-ins, yielding a turnout of ${attendancePercentage}%. ${ratingsCount > 0 ? `We recorded ${ratingsCount} feedback submissions with an average rating of ${averageRating}/5.` : 'No direct attendee feedback comments have been recorded yet.'} Financially, the event generated $${revenue.toLocaleString()} in ticket revenue.`,
        successScore: score,
        strengths,
        weaknesses,
        satisfactionAnalysis: ratingsCount > 0 
          ? `Attendee satisfaction is rated at ${averageRating}/5 across ${ratingsCount} surveys. The sentiment is generally positive, highlighting strong coordination and valuable category relevance.`
          : "Insufficient satisfaction surveys have been logged. Standard fallback metrics assume solid organizational outcomes with general satisfaction matching attendance interest.",
        attendanceAnalysis: `Turnout reached ${attendancePercentage}% (${totalCheckIns} attended of ${totalRegistrations} signups). Turnout velocity indicates standard audience commitment, though pre-event notifications could further minimize turnout leakage.`,
        revenueAnalysis: `Gross ticketing revenue is $${revenue.toLocaleString()} against a target of $${((event.capacity || 100) * (event.ticketPrice || 0)).toLocaleString()}. Room remains to optimize price elasticity or increase marketing outreach to exhaust capacity limits.`,
        engagementAnalysis: `Engagement score estimates are stable. The high turnouts correlate with robust topic relevance, but qualitative comments indicate room for deeper audience participation or active workshop exercises.,`,
        risks: [
          attendancePercentage < 60 ? "High registrant leakage poses a threat to food, beverage, or seating commitments." : "Minor attendance leakage during long event intervals.",
          ratingsCount < 2 ? "Low feedback sampling rates risk hiding underlying attendee frustration or technical issues." : "Logistics coordination may bottleneck if attendance climbs significantly."
        ],
        recommendations,
        improvements
      };
    }

    // 4. Save report in DB or Memory
    let savedReflection: any = null;
    if (!dbStatus.fallback) {
      savedReflection = await ReflectionModel.findOneAndUpdate(
        { eventId },
        {
          eventId,
          eventTitle: event.title,
          eventCategory: event.category,
          report: reportJson,
          createdAt: new Date()
        },
        { upsert: true, new: true }
      );
    } else {
      const idx = localReflectionStore.findIndex(r => r.eventId === eventId);
      savedReflection = {
        id: `ref-${Date.now()}`,
        _id: `ref-${Date.now()}`,
        eventId,
        eventTitle: event.title,
        eventCategory: event.category,
        report: reportJson,
        createdAt: new Date()
      };
      if (idx > -1) {
        localReflectionStore[idx] = savedReflection;
      } else {
        localReflectionStore.push(savedReflection);
      }
    }

    return res.json({
      success: true,
      geminiUsed,
      reflection: savedReflection
    });
  } catch (error) {
    console.error("Error generating event reflection:", error);
    return res.status(500).json({ message: "An error occurred while generating the post-event reflection." });
  }
});

// ============================================
// 4. SMART EVENT COMPARISON (GET /api/ai/compare-events/:eventId)
// ============================================
router.get("/compare-events/:eventId", verifyToken, requireRole(["organizer"]), async (req: AuthenticatedRequest, res: Response): Promise<any> => {
  try {
    const { eventId } = req.params;
    const dbStatus = getDbStatus();
    const organizerId = req.user!.id;

    // 1. Fetch current event
    let currentEvent: any = null;
    if (!dbStatus.fallback) {
      currentEvent = await EventModel.findById(eventId);
    } else {
      currentEvent = localEventStore.find(e => e.id === eventId || e._id === eventId);
    }

    if (!currentEvent) {
      return res.status(404).json({ message: "Event not found." });
    }

    const isOwner = !currentEvent.organizerId || currentEvent.organizerId === "system" || currentEvent.organizerId === organizerId;
    if (!isOwner) {
      return res.status(403).json({ message: "Access denied. Only the coordinator of this event can run comparisons." });
    }

    // Helper function to compute complete metrics for an event
    const getEventMetrics = async (evt: any) => {
      const id = evt._id?.toString() || evt.id;
      let regs: any[] = [];
      let fbs: any[] = [];

      if (!dbStatus.fallback) {
        regs = await RegistrationModel.find({ event: id });
        fbs = await FeedbackModel.find({ event: id });
      } else {
        regs = localRegistrationStore.filter(r => r.event === id);
        fbs = localFeedbackStore.filter(f => f.event === id);
      }

      const totalRegs = regs.filter(r => r.registrationStatus !== "cancelled").length;
      const totalChecks = regs.filter(r => r.registrationStatus === "attended" || r.checkInTime).length;
      const attendancePct = totalRegs > 0 ? Math.round((totalChecks / totalRegs) * 100) : 0;
      const rev = totalRegs * (evt.ticketPrice || 0);
      const avgRat = fbs.length > 0 ? Number((fbs.reduce((sum, f) => sum + f.rating, 0) / fbs.length).toFixed(1)) : 0;

      // Success score
      let score = 75;
      if (attendancePct > 0) score = Math.round(attendancePct * 0.4 + 40);
      if (avgRat > 0) {
        score = Math.min(100, Math.round(score + (avgRat / 5) * 20));
      } else {
        score = Math.min(92, score + 10);
      }

      return {
        id,
        title: evt.title,
        category: evt.category,
        date: evt.date,
        totalRegs,
        totalChecks,
        attendancePct,
        revenue: rev,
        averageRating: avgRat,
        successScore: score
      };
    };

    const targetMetrics = await getEventMetrics(currentEvent);

    // 2. Fetch all events for category and organizer
    let allEvents: any[] = [];
    if (!dbStatus.fallback) {
      allEvents = await EventModel.find({});
    } else {
      allEvents = localEventStore;
    }

    const completedEventsRaw = allEvents.filter(e => {
      return e.status === "completed" || new Date(e.date) <= new Date();
    });

    const completedMetrics = await Promise.all(completedEventsRaw.map(e => getEventMetrics(e)));

    // Organizer completed events
    const organizerCompleted = completedMetrics.filter(m => {
      const rawEvt = allEvents.find(e => (e._id?.toString() || e.id) === m.id);
      return rawEvt && rawEvt.organizerId === organizerId;
    });

    // Category completed events
    const categoryCompleted = completedMetrics.filter(m => m.category === currentEvent.category);

    // Calculate Organizer Averages
    const orgCount = organizerCompleted.length;
    const orgAvgAttendance = orgCount > 0 ? Math.round(organizerCompleted.reduce((sum, m) => sum + m.attendancePct, 0) / orgCount) : 0;
    const orgAvgRevenue = orgCount > 0 ? Math.round(organizerCompleted.reduce((sum, m) => sum + m.revenue, 0) / orgCount) : 0;
    const orgAvgRating = orgCount > 0 ? Number((organizerCompleted.reduce((sum, m) => sum + m.averageRating, 0) / orgCount).toFixed(1)) : 0;
    const orgAvgSuccess = orgCount > 0 ? Math.round(organizerCompleted.reduce((sum, m) => sum + m.successScore, 0) / orgCount) : 0;

    // Calculate Category Averages
    const catCount = categoryCompleted.length;
    const catAvgAttendance = catCount > 0 ? Math.round(categoryCompleted.reduce((sum, m) => sum + m.attendancePct, 0) / catCount) : 0;
    const catAvgRevenue = catCount > 0 ? Math.round(categoryCompleted.reduce((sum, m) => sum + m.revenue, 0) / catCount) : 0;
    const catAvgRating = catCount > 0 ? Number((categoryCompleted.reduce((sum, m) => sum + m.averageRating, 0) / catCount).toFixed(1)) : 0;
    const catAvgSuccess = catCount > 0 ? Math.round(categoryCompleted.reduce((sum, m) => sum + m.successScore, 0) / catCount) : 0;

    const getIndicator = (val: number, avg: number) => {
      if (val > avg) return "better";
      if (val < avg) return "worse";
      return "equal";
    };

    // Performance Ranking among organizer events
    const sortedOrgEvents = [...organizerCompleted].sort((a, b) => b.successScore - a.successScore);
    const rankIndex = sortedOrgEvents.findIndex(m => m.id === targetMetrics.id);
    const rankingStr = orgCount > 0 
      ? `Ranked #${rankIndex + 1} of ${orgCount} completed event${orgCount > 1 ? "s" : ""} hosted by you.`
      : "First completed event on your profile.";

    let growthStatement = "Steady performance matching previous operational benchmarks.";
    if (organizerCompleted.length > 1) {
      const sortedByDate = [...organizerCompleted]
        .filter(m => m.id !== targetMetrics.id)
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      
      if (sortedByDate.length > 0) {
        const prev = sortedByDate[0];
        const attDiff = targetMetrics.attendancePct - prev.attendancePct;
        const revDiff = targetMetrics.revenue - prev.revenue;
        const scoreDiff = targetMetrics.successScore - prev.successScore;

        const parts: string[] = [];
        if (scoreDiff > 0) {
          parts.push(`Success score increased by +${scoreDiff} points`);
        } else if (scoreDiff < 0) {
          parts.push(`Success score shifted by ${scoreDiff} points`);
        }

        if (attDiff > 0) {
          parts.push(`turnout turnout improved by +${attDiff}%`);
        }
        if (revDiff > 0) {
          parts.push(`revenue grew by $${revDiff.toLocaleString()}`);
        } else if (revDiff < 0) {
          parts.push(`revenue decreased by $${Math.abs(revDiff).toLocaleString()}`);
        }

        if (parts.length > 0) {
          growthStatement = `Compared to your last completed event ("${prev.title}"), ${parts.join(", and ")}.`;
        }
      }
    }

    return res.json({
      success: true,
      comparisons: {
        attendance: {
          target: targetMetrics.attendancePct,
          organizerAvg: orgAvgAttendance,
          categoryAvg: catAvgAttendance,
          organizerIndicator: getIndicator(targetMetrics.attendancePct, orgAvgAttendance),
          categoryIndicator: getIndicator(targetMetrics.attendancePct, catAvgAttendance)
        },
        revenue: {
          target: targetMetrics.revenue,
          organizerAvg: orgAvgRevenue,
          categoryAvg: catAvgRevenue,
          organizerIndicator: getIndicator(targetMetrics.revenue, orgAvgRevenue),
          categoryIndicator: getIndicator(targetMetrics.revenue, catAvgRevenue)
        },
        rating: {
          target: targetMetrics.averageRating,
          organizerAvg: orgAvgRating,
          categoryAvg: catAvgRating,
          organizerIndicator: getIndicator(targetMetrics.averageRating, orgAvgRating),
          categoryIndicator: getIndicator(targetMetrics.averageRating, catAvgRating)
        },
        successScore: {
          target: targetMetrics.successScore,
          organizerAvg: orgAvgSuccess,
          categoryAvg: catAvgSuccess,
          organizerIndicator: getIndicator(targetMetrics.successScore, orgAvgSuccess),
          categoryIndicator: getIndicator(targetMetrics.successScore, catAvgSuccess)
        },
        growthTrends: growthStatement,
        performanceRanking: rankingStr,
        organizerTotalCompletedCount: orgCount,
        categoryTotalCompletedCount: catCount
      }
    });

  } catch (error) {
    console.error("Error executing event comparisons:", error);
    return res.status(500).json({ message: "An error occurred while compiling event comparison diagnostics." });
  }
});

export default router;
