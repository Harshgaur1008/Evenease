import mongoose, { Schema } from "mongoose";

export interface IFeedback {
  _id?: string;
  user: string; // User ID (Firebase UID / Local ID)
  event: string; // Event ID (Firestore ID / Local ID)
  rating: number; // 1 to 5
  feedbackText: string;
  createdAt: Date;
}

const FeedbackSchema = new Schema<IFeedback>({
  user: { type: String, required: true, index: true },
  event: { type: String, required: true, index: true },
  rating: { type: Number, required: true, min: 1, max: 5 },
  feedbackText: { type: String, required: true },
  createdAt: { type: Date, default: Date.now }
});

let feedbackModel: mongoose.Model<IFeedback>;
try {
  feedbackModel = mongoose.model<IFeedback>("Feedback");
} catch {
  feedbackModel = mongoose.model<IFeedback>("Feedback", FeedbackSchema);
}

export const FeedbackModel = feedbackModel;

export interface ILocalFeedback extends IFeedback {
  id: string;
}

export const localFeedbackStore: ILocalFeedback[] = [];
