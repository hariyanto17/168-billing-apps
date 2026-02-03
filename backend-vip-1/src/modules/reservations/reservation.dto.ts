export interface CreateReservationDto {
  autoTurnOn: boolean;
  createBy: string;
  customerName: string;
  location: string;
  phoneNumber: string;
  startTime: number;
  tableNumber: number;
  totalHours: number;
  notes?: string;
}

export interface UpdateReservationDto {
  autoTurnOn?: boolean;
  customerName?: string;
  phoneNumber?: string;
  totalHours?: number;
  status?: "pending" | "active" | "completed" | "cancelled";
  notes?: string;
}

export interface ReservationQuery {
  status?: string;
  date?: string;
  createBy?: string;
  tableNumber?: number;
}

export interface ReservationResponse {
  id: string;
  autoTurnOn: boolean;
  createBy: string;
  createdAt: Date;
  customerName: string;
  location: string;
  phoneNumber: string;
  startTime: number;
  endTime: number;
  tableNumber: number;
  totalHours: number;
  status: string;
  notes?: string | null;
  updatedAt: Date;
}
