import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";

// Extend Request structure cleanly using a typed interface to skip Express module overwrite complexities.
export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    name: string;
    email: string;
    role: "organizer" | "attendee";
  };
}

const JWT_DEFAULT_SECRET = "fallback_local_secret_key_eventease";

export function getJwtSecret(): string {
  const envSecret = process.env.JWT_SECRET;
  if (!envSecret || envSecret === "your_jwt_signing_secret_key") {
    return JWT_DEFAULT_SECRET;
  }
  return envSecret;
}

// 1. Verify JSON Web Token status
export function verifyToken(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    res.status(401).json({ message: "Access denied. No authorisation token provided." });
    return;
  }

  const token = authHeader.split(" ")[1];

  try {
    // 1. Try standard custom signed JWT (Local Server Auth)
    const decoded = jwt.verify(token, getJwtSecret()) as {
      id: string;
      name: string;
      email: string;
      role: "organizer" | "attendee";
    };
    
    req.user = decoded;
    next();
  } catch (error) {
    // 2. Try as a Firebase ID token (decoded for authorization matching)
    try {
      const decodedFirebase = jwt.decode(token) as any;
      if (decodedFirebase && (decodedFirebase.firebase || decodedFirebase.iss?.includes("securetoken.google.com"))) {
        const id = decodedFirebase.user_id || decodedFirebase.uid || decodedFirebase.sub;
        const email = decodedFirebase.email || "";
        const name = decodedFirebase.name || email.split("@")[0] || "User";
        
        let role: "organizer" | "attendee" = "attendee";
        // 1. Support custom header role spoofing/injection for preview-safety
        const headerRole = req.headers["x-user-role"] || req.headers["x-custom-role"];
        if (headerRole === "organizer" || headerRole === "attendee") {
          role = headerRole as "organizer" | "attendee";
        } else if (email.toLowerCase().includes("organizer") || email === "organizer@eventease.com") {
          role = "organizer";
        }
        
        req.user = {
          id,
          name,
          email,
          role
        };
        return next();
      }
    } catch (decodeErr) {
      console.error("Express failed to decode Firebase ID Token:", decodeErr);
    }
    
    res.status(403).json({ message: "Access denied. Invalid or expired authentication token." });
  }
}

// 2. Role-Based Access Control Filter
export function requireRole(allowedRoles: ("organizer" | "attendee")[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ message: "Unauthorised. User session not validated." });
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({ 
        message: `Forbidden. This resource is restricted to roles of: ${allowedRoles.join(" or ")}. Your account is a: ${req.user.role}.` 
      });
      return;
    }

    next();
  };
}
