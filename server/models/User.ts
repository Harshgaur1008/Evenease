import mongoose, { Schema } from "mongoose";

export interface IUser {
  _id?: string;
  name: string;
  email: string;
  passwordHash: string;
  role: "organizer" | "attendee";
  createdAt: Date;
  interests?: string[];
  preferredCategories?: string[];
}

const UserSchema = new Schema<IUser>({
  _id: { type: String },
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, index: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true },
  role: { type: String, required: true, enum: ["organizer", "attendee"], default: "attendee" },
  createdAt: { type: Date, default: Date.now },
  interests: { type: [String], default: [] },
  preferredCategories: { type: [String], default: [] }
});

let userModel: mongoose.Model<IUser>;
try {
  userModel = mongoose.model<IUser>("User");
} catch {
  userModel = mongoose.model<IUser>("User", UserSchema);
}
export const UserModel = userModel;

// In-Memory Database Fallback Store for Instant Previews
export interface ILocalUser extends IUser {
  id: string;
}

export const localUserStore: ILocalUser[] = [];
