export type UserRole = "organizer" | "attendee";

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt?: string;
}

export interface Event {
  _id?: string; // MongoDB object identifier
  id?: string;  // Local fallback identifier
  title: string;
  description: string;
  category: string;
  location: string;
  eventType: "online" | "offline";
  startDate: string;
  endDate: string;
  maxAttendees: number;
  ticketPrice: number;
  bannerImage: string;
  organizerId: string;
  organizerName?: string;
  status: "draft" | "published" | "completed" | "cancelled";
  attendees: string[]; // array of registered attendee User IDs
  createdAt?: string;
  updatedAt?: string;
  // Compatibility with older properties
  date?: string | Date;
  capacity?: number;
  image?: string;
}

export interface DbStatus {
  connected: boolean;
  fallback: boolean;
  connectionType: string;
}

export interface AuthState {
  user: User | null;
  token: string | null;
  loading: boolean;
  dbStatus: DbStatus | null;
}
