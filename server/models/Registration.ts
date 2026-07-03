import mongoose, { Schema } from "mongoose";

export interface IRegistration {
  user: string; // References User ID string (Firebase UID / Local ID)
  event: string; // References Event ID string (Firestore ID / Local ID)
  registrationDate: Date;
  registrationStatus: "registered" | "cancelled" | "attended";
  ticketId: string; // Unique ticket identifier
  qrCode: string; // Base64 or Image URL
  checkInTime?: Date;
  createdAt: Date;
}

const RegistrationSchema = new Schema<IRegistration>({
  user: { type: String, required: true, index: true },
  event: { type: String, required: true, index: true },
  registrationDate: { type: Date, default: Date.now },
  registrationStatus: {
    type: String,
    required: true,
    enum: ["registered", "cancelled", "attended"],
    default: "registered"
  },
  ticketId: { type: String, required: true, unique: true, index: true },
  qrCode: { type: String, required: true },
  checkInTime: { type: Date },
  createdAt: { type: Date, default: Date.now }
});

// Avoid model recompilation errors
let registrationModel: mongoose.Model<IRegistration>;
try {
  registrationModel = mongoose.model<IRegistration>("Registration");
} catch {
  registrationModel = mongoose.model<IRegistration>("Registration", RegistrationSchema);
}

export const RegistrationModel = registrationModel;

// In-Memory Fallback Local Registration Store for Instant Sandbox Previews
export interface ILocalRegistration extends IRegistration {
  id: string;
}

export const localRegistrationStore: ILocalRegistration[] = [];
