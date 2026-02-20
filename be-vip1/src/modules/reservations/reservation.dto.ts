
export interface CreateReservationDto {
  autoTurnOn: boolean;
  createBy: string;
  customerName: string;
  phoneNumber: string;
  startTime: number; // Hour of day (0-23)
  tableId: string;
  totalHours: number;
  location?: string;
  notes?: string;
}

export interface UpdateReservationDto {
  autoTurnOn?: boolean;
  customerName?: string;
  phoneNumber?: string;
  totalHours?: number;
  status?: "pending" | "active" | "completed" | "cancelled";
  notes?: string;
  tableId?: string;
}

export interface ReservationQuery {
  status?: string;
  date?: string;
  createBy?: string;
  tableId?: string;
}

export interface ReservationResponse {
  id: string;
  autoTurnOn: boolean;
  createBy: string;
  createdAt: Date;
  customerName: string;
  phoneNumber: string;
  startTime: number;
  tableId: string;
  totalHours: number;
  status: string;
  location: string;
  notes?: string | null;
  updatedAt: Date;
}
