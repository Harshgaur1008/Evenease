import React, { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { 
  createUserWithEmailAndPassword, 
  signInWithEmailAndPassword, 
  signOut, 
  onAuthStateChanged,
  User as FirebaseUser
} from "firebase/auth";
import { 
  doc, 
  getDoc, 
  setDoc,
  getDocs,
  collection
} from "firebase/firestore";
import { auth, db, handleFirestoreError, OperationType } from "../firebase";
import { User, AuthState, DbStatus, UserRole } from "../types";

interface AuthContextType extends AuthState {
  login: (email: string, password: string) => Promise<{ success: boolean; message: string }>;
  register: (name: string, email: string, password: string, role: UserRole) => Promise<{ success: boolean; message: string }>;
  logout: () => void;
  refreshUserData: () => Promise<void>;
  checkSystemStatus: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({
    user: null,
    token: null,
    loading: true,
    dbStatus: {
      connected: true,
      fallback: false,
      connectionType: "Firebase Cloud Firestore & Authentication"
    }
  });

  // Check Firestore connection status
  const checkSystemStatus = async () => {
    try {
      // Run a simple lightweight live fetch
      const usersCol = collection(db, "users");
      await getDocs(usersCol);
      setState((prev) => ({
        ...prev,
        dbStatus: {
          connected: true,
          fallback: false,
          connectionType: "Firebase Cloud Firestore (Authorized Session Router)"
        }
      }));
    } catch (err) {
      console.warn("Could not query general collections on startup.", err);
    }
  };

  // Restore and keep authentication in sync using standard Firebase listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser: FirebaseUser | null) => {
      if (firebaseUser) {
        try {
          const userDocRef = doc(db, "users", firebaseUser.uid);
          const docSnapshot = await getDoc(userDocRef);
          
          if (docSnapshot.exists()) {
            const profileData = docSnapshot.data();
            const localUser: User = {
              id: firebaseUser.uid,
              name: profileData.name || firebaseUser.displayName || firebaseUser.email?.split("@")[0] || "User",
              email: firebaseUser.email || "",
              role: (profileData.role || "attendee") as UserRole,
              createdAt: profileData.createdAt
            };

            const token = await firebaseUser.getIdToken();
            setState((prev) => ({
              ...prev,
              user: localUser,
              token,
              loading: false
            }));
          } else {
            // Profile does not exist (e.g. created directly via Console)
            const localUser: User = {
              id: firebaseUser.uid,
              name: firebaseUser.displayName || firebaseUser.email?.split("@")[0] || "User",
              email: firebaseUser.email || "",
              role: "attendee",
              createdAt: new Date().toISOString()
            };
            
            // Auto write default profile shape
            await setDoc(userDocRef, localUser);
            const token = await firebaseUser.getIdToken();
            setState((prev) => ({
              ...prev,
              user: localUser,
              token,
              loading: false
            }));
          }
        } catch (error) {
          console.error("Failed to fetch Firebase user profile document:", error);
          setState((prev) => ({
            ...prev,
            user: null,
            token: null,
            loading: false
          }));
        }
      } else {
        setState((prev) => ({
          ...prev,
          user: null,
          token: null,
          loading: false
        }));
      }
    });

    checkSystemStatus();
    return () => unsubscribe();
  }, []);

  // Fetch updated user profiles
  const refreshUserData = async () => {
    const currentUser = auth.currentUser;
    if (!currentUser) return;
    try {
      const userDocRef = doc(db, "users", currentUser.uid);
      const docSnapshot = await getDoc(userDocRef);
      if (docSnapshot.exists()) {
        const profileData = docSnapshot.data();
        setState((prev) => ({
          ...prev,
          user: {
            id: currentUser.uid,
            name: profileData.name || currentUser.displayName || currentUser.email?.split("@")[0] || "User",
            email: currentUser.email || "",
            role: (profileData.role || "attendee") as UserRole,
            createdAt: profileData.createdAt
          }
        }));
      }
    } catch (error) {
      console.error("Failed to sync latest profile data:", error);
    }
  };

  // Register dynamic new accounts
  const register = async (name: string, email: string, password: string, role: UserRole) => {
    try {
      const userCredential = await createUserWithEmailAndPassword(auth, email.trim(), password);
      const firebaseUser = userCredential.user;
      
      const profile: User = {
        id: firebaseUser.uid,
        name: name.trim(),
        email: email.toLowerCase().trim(),
        role,
        createdAt: new Date().toISOString()
      };

      // Write profile to Firestore
      try {
        await setDoc(doc(db, "users", firebaseUser.uid), profile);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${firebaseUser.uid}`);
      }

      const token = await firebaseUser.getIdToken();
      setState((prev) => ({
        ...prev,
        user: profile,
        token
      }));

      return { success: true, message: "Registration successful! Welcome to EventEase." };
    } catch (error: any) {
      console.error("Error in registration:", error);
      let message = "Registration failed. Please try again.";
      if (error.code === "auth/email-already-in-use") {
        message = "An account with this email address already exists in Firebase Auth.";
      } else if (error.code === "auth/weak-password") {
        message = "Password criteria failed: secure passwords must be at least 6 characters.";
      } else if (error.code === "auth/invalid-email") {
        message = "Invalid email format.";
      }
      return { success: false, message };
    }
  };

  // Register or sign in existing account
  const login = async (email: string, password: string) => {
    const trimmedEmail = email.toLowerCase().trim();
    try {
      let userCredential;
      try {
        userCredential = await signInWithEmailAndPassword(auth, trimmedEmail, password);
      } catch (authErr: any) {
        // Safe Dev Sandbox auto-provisioning fallback
        if (
          (authErr.code === "auth/user-not-found" || authErr.code === "auth/invalid-credential" || authErr.code === "auth/invalid-login-credentials") &&
          (trimmedEmail === "organizer@eventease.com" || trimmedEmail === "attendee@eventease.com") &&
          password === "password123"
        ) {
          console.log(`Auto provisioning preset developer user: ${trimmedEmail}`);
          userCredential = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
          const firebaseUser = userCredential.user;
          const role: UserRole = trimmedEmail === "organizer@eventease.com" ? "organizer" : "attendee";
          const dName = trimmedEmail === "organizer@eventease.com" ? "Emily Organizer" : "Alex Attendee";
          
          const profile: User = {
            id: firebaseUser.uid,
            name: dName,
            email: trimmedEmail,
            role,
            createdAt: new Date().toISOString()
          };

          // Core write to Firestore
          await setDoc(doc(db, "users", firebaseUser.uid), profile);
        } else {
          throw authErr;
        }
      }

      const firebaseUser = userCredential.user;
      const userDocRef = doc(db, "users", firebaseUser.uid);
      const docSnapshot = await getDoc(userDocRef);
      
      let profile: User;
      if (docSnapshot.exists()) {
        const stored = docSnapshot.data();
        profile = {
          id: firebaseUser.uid,
          name: stored.name || firebaseUser.email?.split("@")[0] || "User",
          email: firebaseUser.email || "",
          role: (stored.role || "attendee") as UserRole,
          createdAt: stored.createdAt
        };
      } else {
        profile = {
          id: firebaseUser.uid,
          name: firebaseUser.email?.split("@")[0] || "User",
          email: firebaseUser.email || "",
          role: "attendee",
          createdAt: new Date().toISOString()
        };
        await setDoc(userDocRef, profile);
      }

      const token = await firebaseUser.getIdToken();
      setState((prev) => ({
        ...prev,
        user: profile,
        token
      }));

      return { success: true, message: "Welcome back! Login successful." };
    } catch (error: any) {
      console.error("Login component error:", error);
      let message = "Credentials incorrect. Verification failed.";
      if (error.code === "auth/user-not-found" || error.code === "auth/wrong-password" || error.code === "auth/invalid-credential") {
        message = "Authentication rejected: Invalid email or password.";
      } else if (error.code === "auth/user-disabled") {
        message = "This user account has been disabled in Firebase Console.";
      }
      return { success: false, message };
    }
  };

  // Clean log out
  const logout = async () => {
    try {
      await signOut(auth);
      setState((prev) => ({
        ...prev,
        user: null,
        token: null
      }));
    } catch (err) {
      console.error("Error signing out from Firebase:", err);
    }
  };

  return (
    <AuthContext.Provider value={{ ...state, login, register, logout, refreshUserData, checkSystemStatus }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be defined inside an AuthProvider element scope.");
  }
  return context;
}

