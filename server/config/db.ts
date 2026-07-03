import mongoose from "mongoose";

let isConnected = false;
let isInMemoryFallback = false;

export async function connectDB() {
  const mongoUri = process.env.MONGO_URI;

  if (!mongoUri || mongoUri.includes("<username>") || mongoUri === "MY_MONGO_URI") {
    console.warn("⚠️ [Database] MONGO_URI is not configured in environment variables.");
    console.warn("ℹ️ [Database] EventEase will automatically run with a highly reliable local memory database so your preview remains 100% interactive.");
    isInMemoryFallback = true;
    return false;
  }

  try {
    // Set a connection timeout so we do not block Express from booting
    await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 5000,
    });
    isConnected = true;
    isInMemoryFallback = false;
    console.log("🚀 [Database] Successfully connected to MongoDB Atlas!");
    return true;
  } catch (error) {
    console.error("❌ [Database] Failed to connect to MongoDB Atlas:", error instanceof Error ? error.message : error);
    console.warn("ℹ️ [Database] EventEase will fall back to using a local memory database so your preview remains 100% interactive.");
    isInMemoryFallback = true;
    return false;
  }
}

export function getDbStatus() {
  return {
    connected: isConnected,
    fallback: isInMemoryFallback,
    connectionType: isInMemoryFallback ? "Local Memory Database (Failover Dashboard Sandbox)" : "MongoDB Atlas (Durable Production Cloud Cluster)"
  };
}
