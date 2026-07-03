import express from "express";
import path from "path";
import dotenv from "dotenv";
import { createServer as createViteServer } from "vite";
import { connectDB, getDbStatus } from "./server/config/db.ts";
import authRoutes from "./server/routes/auth.ts";
import eventRoutes from "./server/routes/events.ts";
import registrationsRoutes from "./server/routes/registrations.ts";
import checkinRoutes from "./server/routes/checkin.ts";
import analyticsRoutes from "./server/routes/analytics.ts";
import aiRoutes from "./server/routes/ai.ts";
import recommendationsRoutes from "./server/routes/recommendations.ts";
import feedbackRoutes from "./server/routes/feedback.ts";

// Configure local env configuration (if present)
dotenv.config();

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Robustly handle JSON payloads for register, login, and creating events
  app.use(express.json());

  // Establish Database connection (Atlas or fallback gracefully)
  await connectDB();

  // API router mount points
  app.use("/api/auth", authRoutes);
  app.use("/api/events", eventRoutes);
  app.use("/api/registrations", registrationsRoutes);
  app.use("/api/checkin", checkinRoutes);
  app.use("/api/analytics", analyticsRoutes);
  app.use("/api/ai", aiRoutes);
  app.use("/api/recommendations", recommendationsRoutes);
  app.use("/api/feedback", feedbackRoutes);

  // General App System-State monitoring endpoint (very useful for debugging MongoDB status in preview!)
  app.get("/api/system/status", (req, res) => {
    res.json({
      status: "online",
      service: "EventEase Core Engine",
      currentTime: new Date(),
      database: getDbStatus()
    });
  });

  // Serve static UI assets or delegate routes dynamically to Vite middleware
  if (process.env.NODE_ENV !== "production") {
    console.log("🛠️ [Server] Running in DEVELOPMENT mode. Mounting live Vite HMR pipeline...");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    console.log("📦 [Server] Running in PRODUCTION mode. Serving pre-compiled static pages...");
    const distPath = path.join(process.cwd(), "dist");
    
    // Serve static frontend files from 'dist'
    app.use(express.static(distPath));
    
    // Catch-all requests to index.html for SPA (React Router DOM setup compatibility)
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`📡 [Server] EventEase services actively monitoring on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("🚨 [Server] Failed during initialization phase:", err);
});
