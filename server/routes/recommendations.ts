import { Router, Response } from "express";
import { GoogleGenAI, Type } from "@google/genai";
import { verifyToken, AuthenticatedRequest } from "../middleware/auth.ts";
import { UserModel, localUserStore } from "../models/User.ts";
import { EventModel, localEventStore } from "../models/Event.ts";
import { RegistrationModel, localRegistrationStore } from "../models/Registration.ts";
import { getDbStatus } from "../config/db.ts";
import { generateContentWithRetry } from "../utils/gemini.ts";

const router = Router();

// Lazy-loaded Gemini Client
let aiClient: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "your_gemini_api_key_here") {
    return null;
  }
  if (!aiClient) {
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

// -------------------------------------------------------------
// HELPER: PROGRAMMATIC PERSONALIZED RECOMMENDATIONS (FALLBACK)
// -------------------------------------------------------------
function getProgrammaticPersonalized(
  userInterests: string[],
  userCategories: string[],
  registeredEventIds: Set<string>,
  availableEvents: any[],
  popularityCounts: Record<string, number>
) {
  const scored = availableEvents
    .filter(e => !registeredEventIds.has(e.id && e.id.toString()))
    .map(event => {
      let score = 30; // Base score
      const reasons: string[] = [];

      // Category match
      if (userCategories.some(cat => cat.toLowerCase() === event.category.toLowerCase())) {
        score += 35;
        reasons.push(`aligned with your preferred category (${event.category})`);
      }

      // Interests match
      const titleLower = event.title.toLowerCase();
      const descLower = (event.description || "").toLowerCase();
      const matchedInterests = userInterests.filter(interest => 
        titleLower.includes(interest.toLowerCase()) || 
        descLower.includes(interest.toLowerCase())
      );

      if (matchedInterests.length > 0) {
        score += 20 * matchedInterests.length;
        reasons.push(`matches your interest in "${matchedInterests.join(", ")}"`);
      }

      // Popularity boost
      const signups = popularityCounts[event.id] || 0;
      if (signups > 0) {
        score += Math.min(15, signups * 3);
        reasons.push(`gaining high attending session velocity`);
      }

      // Normalize score between 10 and 99
      const finalScore = Math.max(15, Math.min(99, score));
      
      let reasonText = "";
      if (reasons.length > 0) {
        reasonText = "We suggest this event because it is " + reasons.join(" AND ") + ".";
      } else {
        reasonText = `Recommended as a popular active event in ${event.category || "General"}.`;
      }

      return {
        eventId: event.id,
        title: event.title,
        category: event.category,
        score: finalScore,
        reason: reasonText,
        description: event.description || "",
        location: event.location || "TBD",
        capacity: event.capacity || event.maxAttendees || 100,
        image: event.image || event.bannerImage || "",
        ticketPrice: event.ticketPrice || 0,
        date: event.date || event.startDate || new Date().toISOString(),
        organizerId: event.organizerId || "system"
      };
    });

  // Sort descending by score
  return scored.sort((a, b) => b.score - a.score);
}

// -------------------------------------------------------------
// 1. GET PERSONALIZED RECOMMENDATIONS
// GET /api/recommendations/personalized
// -------------------------------------------------------------
router.get("/personalized", verifyToken, async (req: AuthenticatedRequest, res: Response): Promise<any> => {
  try {
    const userId = req.user!.id;
    const dbStatus = getDbStatus();

    // A. FETCH USER PROFILE
    let userInterests: string[] = [];
    let userCategories: string[] = [];

    if (!dbStatus.fallback) {
      const dbUser = await UserModel.findById(userId);
      if (dbUser) {
        userInterests = dbUser.interests || [];
        userCategories = dbUser.preferredCategories || [];
      }
    } else {
      const match = localUserStore.find(u => u.id === userId);
      if (match) {
        userInterests = match.interests || [];
        userCategories = match.preferredCategories || [];
      }
    }

    // B. FETCH REGISTRATIONS (to exclude and understand register/attendance history)
    let registeredIds = new Set<string>();
    let registeredTitles: string[] = [];
    let attendedTitles: string[] = [];

    if (!dbStatus.fallback) {
      const dbRegs = await RegistrationModel.find({ user: userId });
      for (const reg of dbRegs) {
        if (reg.registrationStatus === "registered" || reg.registrationStatus === "attended") {
          registeredIds.add(reg.event.toString());
          // Look up title if possible
          const dbEvent = await EventModel.findById(reg.event);
          if (dbEvent) {
            registeredTitles.push(dbEvent.title);
            if (reg.registrationStatus === "attended") {
              attendedTitles.push(dbEvent.title);
            }
          }
        }
      }
    } else {
      const sandboxRegs = localRegistrationStore.filter(r => r.user === userId);
      for (const reg of sandboxRegs) {
        if (reg.registrationStatus === "registered" || reg.registrationStatus === "attended") {
          registeredIds.add(reg.event);
          const sEvent = localEventStore.find(e => e.id === reg.event);
          if (sEvent) {
            registeredTitles.push(sEvent.title);
            if (reg.registrationStatus === "attended") {
              attendedTitles.push(sEvent.title);
            }
          }
        }
      }
    }

    // C. FETCH ALL PUBLISHED EVENTS
    let allPublishedEvents: any[] = [];
    if (!dbStatus.fallback) {
      const eList = await EventModel.find({ status: { $ne: "draft" } });
      allPublishedEvents = eList.map(e => ({
        id: e._id.toString(),
        title: e.title,
        description: e.description,
        category: e.category,
        location: e.location,
        ticketPrice: e.ticketPrice || 0,
        createdAt: e.createdAt
      }));
    } else {
      allPublishedEvents = localEventStore
        .filter(e => (e as any).status !== "draft")
        .map(e => ({
          id: e.id,
          title: e.title,
          description: e.description,
          category: e.category,
          location: e.location,
          ticketPrice: e.ticketPrice || 0,
          createdAt: e.createdAt
        }));
    }

    // Calculate popularity registration counts
    const popularityCounts: Record<string, number> = {};
    if (!dbStatus.fallback) {
      const allRegs = await RegistrationModel.find({ registrationStatus: { $in: ["registered", "attended"] } });
      for (const reg of allRegs) {
        const evIdStr = reg.event.toString();
        popularityCounts[evIdStr] = (popularityCounts[evIdStr] || 0) + 1;
      }
    } else {
      const activeRegs = localRegistrationStore.filter(r => r.registrationStatus === "registered" || r.registrationStatus === "attended");
      for (const reg of activeRegs) {
        popularityCounts[reg.event] = (popularityCounts[reg.event] || 0) + 1;
      }
    }

    // Filter events the user is NOT registered for
    const recommendableEvents = allPublishedEvents.filter(e => !registeredIds.has(e.id));

    // If there are no recommendable events, return empty
    if (recommendableEvents.length === 0) {
      return res.json([]);
    }

    // D. ATTEMPT GEMINI RECOMMENDER
    const ai = getAiClient();
    if (ai) {
      try {
        const systemPrompt = `You are the master AI recommender system of the event planning social space 'EventEase'.
Given details of a user's interests, preferred categories, event registrations, and attendance history, analyze the available events list and formulate the best, most relevant recommendations.

Return your response in structured JSON with a top-level array of recommended events matching the following schema structure:
[
  {
    "eventId": string,
    "title": string,
    "category": string,
    "score": number (an integer match confidence score between 40 and 100),
    "reason": string (a concise personalized 1-2 sentence description explaining exactly WHY this is smart for them, making reference to their matching preferred categories, interests, or registration themes)
  }
]`;

        const userContext = {
          userInterests,
          userCategories,
          registeredEventTitles: registeredTitles,
          attendedEventTitles: attendedTitles
        };

        const listForAi = recommendableEvents.slice(0, 15).map(e => ({
          eventId: e.id,
          title: e.title,
          category: e.category,
          description: e.description ? e.description.substring(0, 120) : ""
        }));

        const promptText = `User preference profile:
${JSON.stringify(userContext, null, 2)}

Available tomorrow-and-further events catalog (choose the best matches):
${JSON.stringify(listForAi, null, 2)}

Select and rank the top 4 most suitable recommendations. Keep reasons highly compelling, authentic, and free from corporate jargon.`;

        const response = await generateContentWithRetry(ai, {
          initialModel: "gemini-3.5-flash",
          contents: promptText,
          config: {
            systemInstruction: systemPrompt,
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  eventId: { type: Type.STRING },
                  title: { type: Type.STRING },
                  category: { type: Type.STRING },
                  score: { type: Type.INTEGER },
                  reason: { type: Type.STRING }
                },
                required: ["eventId", "title", "category", "score", "reason"]
              }
            }
          }
        });

        const jsonText = response.text || "[]";
        const aiRecommendations = JSON.parse(jsonText);
        
        if (Array.isArray(aiRecommendations) && aiRecommendations.length > 0) {
          // Re-embed proper titles/categories if Gemini returns mismatched labels
          const finalResult = aiRecommendations.map(aiRec => {
            const matchedOrig = recommendableEvents.find(orig => orig.id === aiRec.eventId || (orig._id && orig._id.toString() === aiRec.eventId));
            return {
              eventId: aiRec.eventId,
              title: matchedOrig ? matchedOrig.title : aiRec.title,
              category: matchedOrig ? matchedOrig.category : aiRec.category,
              score: aiRec.score || 75,
              reason: aiRec.reason || "Matches your target profile parameters.",
              description: matchedOrig ? (matchedOrig.description || "") : "",
              location: matchedOrig ? (matchedOrig.location || "TBD") : "TBD",
              capacity: matchedOrig ? (matchedOrig.capacity || matchedOrig.maxAttendees || 100) : 100,
              image: matchedOrig ? (matchedOrig.bannerImage || matchedOrig.image || "") : "",
              ticketPrice: matchedOrig ? (matchedOrig.ticketPrice || 0) : 0,
              date: matchedOrig ? (matchedOrig.startDate || matchedOrig.date || new Date().toISOString()) : new Date().toISOString(),
              organizerId: matchedOrig ? (matchedOrig.organizerId || "system") : "system"
            };
          });
          return res.json(finalResult);
        }
      } catch (aiErr) {
        console.error("Gemini personalization recommendations crashed, falling back to heuristic engine:", aiErr);
      }
    }

    // E. RUN PROGRAMMATIC FALLBACK
    const localRecommendations = getProgrammaticPersonalized(
      userInterests,
      userCategories,
      registeredIds,
      allPublishedEvents,
      popularityCounts
    );

    // Limit to top 5 recommendations
    return res.json(localRecommendations.slice(0, 5));

  } catch (error) {
    console.error("Error in Personalized Recommendations:", error);
    return res.status(500).json({ message: "Unable to calculate personalized matching list." });
  }
});

// -------------------------------------------------------------
// 2. GET SIMILAR EVENTS
// GET /api/recommendations/similar/:eventId
// -------------------------------------------------------------
router.get("/similar/:eventId", async (req, res): Promise<any> => {
  try {
    const targetId = req.params.eventId;
    const dbStatus = getDbStatus();

    // A. FETCH THE TARGET EVENT DETAILS
    let targetEvent: any = null;
    if (!dbStatus.fallback) {
      targetEvent = await EventModel.findById(targetId);
    } else {
      targetEvent = localEventStore.find(e => e.id === targetId);
    }

    if (!targetEvent) {
      return res.status(404).json({ message: "The specified event details could not be found." });
    }

    const tObj = {
      id: targetEvent._id ? targetEvent._id.toString() : targetEvent.id,
      title: targetEvent.title,
      description: targetEvent.description || "",
      category: targetEvent.category || "General"
    };

    // B. FETCH OTHER PUBLISHED EVENTS
    let otherEvents: any[] = [];
    if (!dbStatus.fallback) {
      const eList = await EventModel.find({ status: { $ne: "draft" }, _id: { $ne: targetId } });
      otherEvents = eList.map(e => ({
        id: e._id.toString(),
        title: e.title,
        description: e.description || "",
        category: e.category || "General"
      }));
    } else {
      otherEvents = localEventStore
        .filter(e => (e as any).status !== "draft" && e.id !== targetId)
        .map(e => ({
          id: e.id,
          title: e.title,
          description: e.description || "",
          category: e.category || "General"
        }));
    }

    if (otherEvents.length === 0) {
      return res.json([]);
    }

    // C. ATTEMPT GEMINI SIMILARITY
    const ai = getAiClient();
    if (ai) {
      try {
        const systemPrompt = `You are an AI content matching service for EventEase.
Evaluate and decide which events are most semantically related, similar, or highly complementary to the selected seed event.
Excluding the seed event itself, return the top 3 most similar events in a structured JSON array.

Response schema:
[
  {
    "eventId": string,
    "title": string,
    "category": string,
    "score": number (similarity confidence 1 to 100),
    "reason": string (brief explanation of the overlap in theme, category, or audience)
  }
]`;

        const seedText = `Seed event: ${JSON.stringify(tObj)}`;
        const listText = `Compare with these other catalog entries: ${JSON.stringify(otherEvents.slice(0, 15))}`;

        const promptText = `${seedText}\n\n${listText}\n\nFind and return up to 3 similar events.`;

        const response = await generateContentWithRetry(ai, {
          initialModel: "gemini-3.5-flash",
          contents: promptText,
          config: {
            systemInstruction: systemPrompt,
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  eventId: { type: Type.STRING },
                  title: { type: Type.STRING },
                  category: { type: Type.STRING },
                  score: { type: Type.INTEGER },
                  reason: { type: Type.STRING }
                },
                required: ["eventId", "title", "category", "score", "reason"]
              }
            }
          }
        });

        const jsonText = response.text || "[]";
        const aiSimilarList = JSON.parse(jsonText);

        if (Array.isArray(aiSimilarList) && aiSimilarList.length > 0) {
          const finalSimilar = aiSimilarList.map(item => {
            const originalMatch = otherEvents.find(o => o.id === item.eventId);
            return {
              eventId: item.eventId,
              title: originalMatch ? originalMatch.title : item.title,
              category: originalMatch ? originalMatch.category : item.category,
              score: item.score || 80,
              reason: item.reason || `Highly related to the themes in ${tObj.title}`
            };
          });
          return res.json(finalSimilar);
        }
      } catch (ax) {
        console.error("Gemini similarity calculation failed, falling back to heuristics:", ax);
      }
    }

    // D. FALLBACK MATCH SELECTION
    const fallbackList = otherEvents
      .map(ev => {
        let score = 20;
        const overlappingWords = tObj.title.toLowerCase().split(/\s+/).filter(w => 
          w.length > 3 && ev.title.toLowerCase().includes(w)
        ).length;

        if (ev.category.toLowerCase() === tObj.category.toLowerCase()) {
          score += 55;
        }

        score += overlappingWords * 15;
        const normScore = Math.min(99, score);

        return {
          eventId: ev.id,
          title: ev.title,
          category: ev.category,
          score: normScore,
          reason: ev.category.toLowerCase() === tObj.category.toLowerCase()
            ? `Matches the '${tObj.category}' category of the main event.`
            : `Shared key semantic thematic overlaps.`
        };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);

    return res.json(fallbackList);

  } catch (error) {
    console.error("Error in Similar Events API:", error);
    return res.status(500).json({ message: "Failure calculating event correlations." });
  }
});

// -------------------------------------------------------------
// 3. GET TRENDING EVENTS
// GET /api/recommendations/trending
// -------------------------------------------------------------
router.get("/trending", async (req, res): Promise<any> => {
  try {
    const dbStatus = getDbStatus();

    // A. FETCH ALL ACTIVE EVENTS
    let allPublishedEvents: any[] = [];
    if (!dbStatus.fallback) {
      allPublishedEvents = await EventModel.find({ status: { $ne: "draft" } });
    } else {
      allPublishedEvents = localEventStore.filter(e => (e as any).status !== "draft");
    }

    if (allPublishedEvents.length === 0) {
      return res.json([]);
    }

    // B. COUNT REGISTRATIONS BY EVENT ID
    const registrationCounts: Record<string, number> = {};
    if (!dbStatus.fallback) {
      const activeRegs = await RegistrationModel.find({ registrationStatus: { $in: ["registered", "attended"] } });
      for (const reg of activeRegs) {
        const evIdStr = reg.event.toString();
        registrationCounts[evIdStr] = (registrationCounts[evIdStr] || 0) + 1;
      }
    } else {
      const activeRegs = localRegistrationStore.filter(r => r.registrationStatus === "registered" || r.registrationStatus === "attended");
      for (const reg of activeRegs) {
        registrationCounts[reg.event] = (registrationCounts[reg.event] || 0) + 1;
      }
    }

    // C. STRUCTURE TRENDING RATIO
    const trendingList = allPublishedEvents.map(evt => {
      const eId = evt._id ? evt._id.toString() : evt.id;
      const bookingsCount = registrationCounts[eId] || 0;
      const capacityVal = evt.capacity || evt.maxAttendees || 100;
      
      // Popularity score weights: combination of absolute bookings and fill ratio
      const fillRatio = bookingsCount / capacityVal;
      const score = Math.round(Math.max(10, Math.min(99, (bookingsCount * 12) + (fillRatio * 30))));

      return {
        eventId: eId,
        title: evt.title,
        category: evt.category || "General",
        location: evt.location || "Online",
        date: evt.date || evt.startDate || "",
        image: evt.image || evt.bannerImage || "https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=800",
        registrationsCount: bookingsCount,
        capacity: capacityVal,
        score,
        reason: bookingsCount > 0 
          ? `Gaining viral momentum! ${bookingsCount} attendees registered in the last 48 hours.`
          : "Fresh trending spot - register early to lock in early bird seating!"
      };
    });

    // Sort descending by calculated score
    const result = trendingList.sort((a, b) => b.score - a.score).slice(0, 4);
    return res.json(result);

  } catch (error) {
    console.error("Error calculating trending list:", error);
    return res.status(500).json({ message: "Unable to calculate trending listings list." });
  }
});

export default router;
