import mongoose, { Schema } from "mongoose";

export interface ITicket {
  ticketId: string; // Unique ticket identifier
  user: string; // References User ID string
  event: string; // References Event ID string
  qrCode: string; // Base64 or Image URL
  checkInTime?: Date;
  issueDate: Date;
  ticketStatus: "active" | "used" | "cancelled";
}

const TicketSchema = new Schema<ITicket>({
  ticketId: { type: String, required: true, unique: true, index: true },
  user: { type: String, required: true, index: true },
  event: { type: String, required: true, index: true },
  qrCode: { type: String, required: true },
  checkInTime: { type: Date },
  issueDate: { type: Date, default: Date.now },
  ticketStatus: {
    type: String,
    required: true,
    enum: ["active", "used", "cancelled"],
    default: "active"
  }
});

let ticketModel: mongoose.Model<ITicket>;
try {
  ticketModel = mongoose.model<ITicket>("Ticket");
} catch {
  ticketModel = mongoose.model<ITicket>("Ticket", TicketSchema);
}

export const TicketModel = ticketModel;

// In-Memory Fallback Local Ticket Store for Instant Sandbox Previews
export interface ILocalTicket extends ITicket {
  id: string;
}

export const localTicketStore: ILocalTicket[] = [];
