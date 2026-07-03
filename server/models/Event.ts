import mongoose, { Schema } from "mongoose";

export interface IEvent {
  _id?: string;
  title: string;
  description: string;
  date: Date;
  location: string;
  organizerId: string; // References User ID
  attendees: string[]; // Lists of User IDs enrolled
  category: string;
  capacity?: number;
  image?: string;
  ticketPrice?: number;
  status?: string;
  createdAt: Date;
}

const EventSchema = new Schema<IEvent>({
  _id: { type: String },
  title: { type: String, required: true, trim: true },
  description: { type: String, required: true },
  date: { type: Date, required: true },
  location: { type: String, required: true },
  organizerId: { type: String, required: true, index: true },
  attendees: [{ type: String }],
  category: { type: String, default: "General" },
  capacity: { type: Number, default: 100 },
  image: { type: String },
  ticketPrice: { type: Number, default: 0 },
  status: { type: String, default: "published" },
  createdAt: { type: Date, default: Date.now }
});

let eventModel: mongoose.Model<IEvent>;
try {
  eventModel = mongoose.model<IEvent>("Event");
} catch {
  eventModel = mongoose.model<IEvent>("Event", EventSchema);
}
export const EventModel = eventModel;

// In-Memory Fallback Event Store so the dashboard state is fully functional instantly
export interface ILocalEvent extends IEvent {
  id: string;
}

export const localEventStore: ILocalEvent[] = [
  {
    id: "evt-1",
    title: "AI & Future of Web Technology Conference",
    description: "An immersive hybrid developer conference exploring generative intelligence, agent workflows, and the future of frontends.",
    date: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000), // 5 days from now
    location: "Global Virtual Stage & San Francisco Hall",
    organizerId: "org-1",
    attendees: [],
    category: "Tech",
    capacity: 100,
    image: "https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=800&auto=format&fit=crop&q=60",
    createdAt: new Date()
  },
  {
    id: "evt-2",
    title: "Eco-Summit: Sustainable Tech Solutions",
    description: "Join scientists, clean-tech engineers, and policy makers to discuss energy grid transitions and nature-positive systems.",
    date: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000), // 15 days from now
    location: "Seattle Innovation Hub & Streamed Online",
    organizerId: "org-2",
    attendees: [],
    category: "Environment",
    capacity: 50,
    image: "https://images.unsplash.com/photo-1501504905252-473c47e087f8?w=800&auto=format&fit=crop&q=60",
    createdAt: new Date()
  }
];
