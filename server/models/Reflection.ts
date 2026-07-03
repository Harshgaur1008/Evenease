import mongoose, { Schema } from "mongoose";

export interface IReflection {
  _id?: string;
  eventId: string;
  eventTitle: string;
  eventCategory: string;
  report: {
    executiveSummary: string;
    successScore: number;
    strengths: string[];
    weaknesses: string[];
    satisfactionAnalysis: string;
    attendanceAnalysis: string;
    revenueAnalysis: string;
    engagementAnalysis: string;
    risks: string[];
    recommendations: string[];
    improvements: string[];
  };
  createdAt: Date;
}

const ReflectionSchema = new Schema<IReflection>({
  eventId: { type: String, required: true, unique: true, index: true },
  eventTitle: { type: String, required: true },
  eventCategory: { type: String, required: true },
  report: {
    executiveSummary: { type: String, required: true },
    successScore: { type: Number, required: true },
    strengths: [{ type: String }],
    weaknesses: [{ type: String }],
    satisfactionAnalysis: { type: String },
    attendanceAnalysis: { type: String },
    revenueAnalysis: { type: String },
    engagementAnalysis: { type: String },
    risks: [{ type: String }],
    recommendations: [{ type: String }],
    improvements: [{ type: String }]
  },
  createdAt: { type: Date, default: Date.now }
});

let reflectionModel: mongoose.Model<IReflection>;
try {
  reflectionModel = mongoose.model<IReflection>("Reflection");
} catch {
  reflectionModel = mongoose.model<IReflection>("Reflection", ReflectionSchema);
}

export const ReflectionModel = reflectionModel;

export interface ILocalReflection extends IReflection {
  id: string;
}

export const localReflectionStore: ILocalReflection[] = [];
