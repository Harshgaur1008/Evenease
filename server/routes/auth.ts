import { Router, Response } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { UserModel, localUserStore, IUser } from "../models/User.ts";
import { getJwtSecret, verifyToken, AuthenticatedRequest } from "../middleware/auth.ts";
import { getDbStatus } from "../config/db.ts";

const router = Router();

// 1. REGISTER ROUTE
router.post("/register", async (req, res): Promise<any> => {
  try {
    const { name, email, password, role } = req.body;

    // Validation
    if (!name || !email || !password || !role) {
      return res.status(400).json({ message: "Please provide all required fields: name, email, password, and role." });
    }

    if (role !== "organizer" && role !== "attendee") {
      return res.status(400).json({ message: "Invalid role value. Role must be 'organizer' or 'attendee'." });
    }

    const normalizedEmail = email.toLowerCase().trim();

    // Securely hash password
    const passwordHash = await bcrypt.hash(password, 10);
    const dbStatus = getDbStatus();

    if (!dbStatus.fallback) {
      // 🚀 Write to actual MongoDB Atlas
      const existingUser = await UserModel.findOne({ email: normalizedEmail });
      if (existingUser) {
        return res.status(400).json({ message: "An account with this email address already exists." });
      }

      const user = await UserModel.create({
        name,
        email: normalizedEmail,
        passwordHash,
        role,
        createdAt: new Date()
      });

      // Generate verification token
      const token = jwt.sign(
        { id: user._id.toString(), name: user.name, email: user.email, role: user.role },
        getJwtSecret(),
        { expiresIn: "24h" }
      );

      return res.status(201).json({
        message: "Registration successful!",
        token,
        user: {
          id: user._id.toString(),
          name: user.name,
          email: user.email,
          role: user.role,
          createdAt: user.createdAt
        },
        databaseInfo: dbStatus
      });
    } else {
      // 💾 Fallback: In-Memory cache for sandbox
      const existingLocalUser = localUserStore.find(u => u.email === normalizedEmail);
      if (existingLocalUser) {
        return res.status(400).json({ message: "An account with this email address already exists." });
      }

      const newId = "usr-" + Math.random().toString(36).substr(2, 9);
      const newLocalUser = {
        id: newId,
        name,
        email: normalizedEmail,
        passwordHash,
        role,
        createdAt: new Date()
      };

      localUserStore.push(newLocalUser);

      const token = jwt.sign(
        { id: newId, name: name, email: normalizedEmail, role: role },
        getJwtSecret(),
        { expiresIn: "24h" }
      );

      return res.status(201).json({
        message: "Registration successful (Using sandbox memory persistence)!",
        token,
        user: {
          id: newId,
          name,
          email: normalizedEmail,
          role,
          createdAt: newLocalUser.createdAt
        },
        databaseInfo: dbStatus
      });
    }
  } catch (error) {
    console.error("Error in registration:", error);
    return res.status(500).json({ message: "Internal server error during user creation." });
  }
});

// 2. LOGIN ROUTE
router.post("/login", async (req, res): Promise<any> => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: "Please provide both your email and password." });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const dbStatus = getDbStatus();

    if (!dbStatus.fallback) {
      // Validate using MongoDB Atlas
      const user = await UserModel.findOne({ email: normalizedEmail });
      if (!user) {
        return res.status(401).json({ message: "Invalid email or password." });
      }

      const isMatch = await bcrypt.compare(password, user.passwordHash);
      if (!isMatch) {
        return res.status(401).json({ message: "Invalid email or password." });
      }

      const token = jwt.sign(
        { id: user._id.toString(), name: user.name, email: user.email, role: user.role },
        getJwtSecret(),
        { expiresIn: "24h" }
      );

      return res.json({
        message: "Login successful!",
        token,
        user: {
          id: user._id.toString(),
          name: user.name,
          email: user.email,
          role: user.role,
          createdAt: user.createdAt
        },
        databaseInfo: dbStatus
      });
    } else {
      // Validate using our Sandbox database
      const user = localUserStore.find(u => u.email === normalizedEmail);
      if (!user) {
        // Since we are running in local memory, let's auto-create some preset accounts for a great sandbox preview experience!
        // Presets:
        // organizer@eventease.com / password123
        // attendee@eventease.com / password123
        if (normalizedEmail === "organizer@eventease.com" && password === "password123") {
          const mockId = "usr-pres-org";
          const mockHash = await bcrypt.hash("password123", 10);
          const devUser = {
            id: mockId,
            name: "Emily Organizer",
            email: "organizer@eventease.com",
            passwordHash: mockHash,
            role: "organizer" as const,
            createdAt: new Date()
          };
          localUserStore.push(devUser);
          
          const token = jwt.sign(
            { id: mockId, name: devUser.name, email: devUser.email, role: devUser.role },
            getJwtSecret(),
            { expiresIn: "24h" }
          );

          return res.json({
            message: "Welcome to our built-in Sandbox organizer profile!",
            token,
            user: {
              id: mockId,
              name: devUser.name,
              email: devUser.email,
              role: devUser.role,
              createdAt: devUser.createdAt
            },
            databaseInfo: dbStatus
          });
        } else if (normalizedEmail === "attendee@eventease.com" && password === "password123") {
          const mockId = "usr-pres-att";
          const mockHash = await bcrypt.hash("password123", 10);
          const devUser = {
            id: mockId,
            name: "Alex Attendee",
            email: "attendee@eventease.com",
            passwordHash: mockHash,
            role: "attendee" as const,
            createdAt: new Date()
          };
          localUserStore.push(devUser);
          
          const token = jwt.sign(
            { id: mockId, name: devUser.name, email: devUser.email, role: devUser.role },
            getJwtSecret(),
            { expiresIn: "24h" }
          );

          return res.json({
            message: "Welcome to our built-in Sandbox attendee profile!",
            token,
            user: {
              id: mockId,
              name: devUser.name,
              email: devUser.email,
              role: devUser.role,
              createdAt: devUser.createdAt
            },
            databaseInfo: dbStatus
          });
        }
        
        return res.status(401).json({ message: "Invalid email or password." });
      }

      const isMatch = await bcrypt.compare(password, user.passwordHash);
      if (!isMatch) {
        return res.status(401).json({ message: "Invalid email or password." });
      }

      const token = jwt.sign(
        { id: user.id, name: user.name, email: user.email, role: user.role },
        getJwtSecret(),
        { expiresIn: "24h" }
      );

      return res.json({
        message: "Login successful (Sandbox Memory matched)!",
        token,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          createdAt: user.createdAt
        },
        databaseInfo: dbStatus
      });
    }
  } catch (error) {
    console.error("Login route error:", error);
    return res.status(500).json({ message: "Server connection failed." });
  }
});

// 3. SECURE IDENTITY RETRIEVAL (GET CURRENT PROFILE STATE)
router.get("/me", verifyToken, async (req: AuthenticatedRequest, res): Promise<any> => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: "Unauthorised access to user profile details." });
    }

    const { id } = req.user;
    const dbStatus = getDbStatus();

    if (!dbStatus.fallback) {
      const user = await UserModel.findById(id).select("-passwordHash");
      if (!user) {
        return res.status(404).json({ message: "Account profile records not found in database." });
      }
      return res.json({ user, databaseInfo: dbStatus });
    } else {
      const user = localUserStore.find(u => u.id === id);
      if (!user) {
        return res.status(404).json({ message: "Account profile records not found in sandbox." });
      }
      return res.json({
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          createdAt: user.createdAt,
          interests: user.interests || [],
          preferredCategories: user.preferredCategories || []
        },
        databaseInfo: dbStatus
      });
    }
  } catch (error) {
    console.error("Error in fetching Profile State:", error);
    return res.status(500).json({ message: "Failure retrieving secure user profile." });
  }
});

// 4. UPDATE USER PROFILE (PUT /api/auth/profile)
router.put("/profile", verifyToken, async (req: AuthenticatedRequest, res): Promise<any> => {
  try {
    const { interests, preferredCategories } = req.body;
    const userId = req.user!.id;
    const dbStatus = getDbStatus();

    if (!dbStatus.fallback) {
      const updatedUser = await UserModel.findByIdAndUpdate(
        userId,
        { interests: interests || [], preferredCategories: preferredCategories || [] },
        { new: true }
      ).select("-passwordHash");
      
      if (!updatedUser) {
        return res.status(404).json({ message: "User not found." });
      }
      return res.json({ message: "Profile updated successfully.", user: updatedUser });
    } else {
      const userIndex = localUserStore.findIndex(u => u.id === userId);
      if (userIndex === -1) {
        return res.status(404).json({ message: "User not found in sandbox." });
      }
      localUserStore[userIndex].interests = interests || [];
      localUserStore[userIndex].preferredCategories = preferredCategories || [];
      
      const updated = {
        id: localUserStore[userIndex].id,
        name: localUserStore[userIndex].name,
        email: localUserStore[userIndex].email,
        role: localUserStore[userIndex].role,
        createdAt: localUserStore[userIndex].createdAt,
        interests: localUserStore[userIndex].interests,
        preferredCategories: localUserStore[userIndex].preferredCategories
      };
      return res.json({ message: "Profile updated in sandbox.", user: updated });
    }
  } catch (error) {
    console.error("Error updating profile:", error);
    return res.status(500).json({ message: "Failed to update profile." });
  }
});

export default router;
