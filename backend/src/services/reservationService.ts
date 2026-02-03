// backend/src/services/reservationService.ts
import { logger } from "./logger";

const BACKEND_VIP1_URL =
  process.env.BACKEND_VIP1_URL || "http://localhost:2104";

interface Reservation {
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
  notes?: string;
  updatedAt: Date;
}

export const getActiveReservations = async (): Promise<Reservation[]> => {
  try {
    const response = await fetch(
      `${BACKEND_VIP1_URL}/api/reservations/active`,
      {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
        },
      },
    );

    if (!response.ok) {
      throw new Error(
        `Backend VIP1 returned ${response.status}: ${response.statusText}`,
      );
    }

    const data = await response.json();
    return data.data || [];
  } catch (error) {
    logger.error("Error fetching active reservations from VIP1:", error);
    return [];
  }
};

export const createReservation = async (
  reservation: Omit<Reservation, "id" | "createdAt" | "updatedAt" | "status">,
): Promise<Reservation | null> => {
  try {
    const response = await fetch(`${BACKEND_VIP1_URL}/api/reservations`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(reservation),
    });

    if (!response.ok) {
      throw new Error(
        `Backend VIP1 returned ${response.status}: ${response.statusText}`,
      );
    }

    const data = await response.json();
    return data.data || null;
  } catch (error) {
    logger.error("Error creating reservation in VIP1:", error);
    return null;
  }
};

export const markReservationAsActive = async (
  reservationId: string,
): Promise<Reservation | null> => {
  try {
    const response = await fetch(
      `${BACKEND_VIP1_URL}/api/reservations/${reservationId}/active`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
      },
    );

    if (!response.ok) {
      throw new Error(
        `Backend VIP1 returned ${response.status}: ${response.statusText}`,
      );
    }

    const data = await response.json();
    return data.data || null;
  } catch (error) {
    logger.error("Error marking reservation as active in VIP1:", error);
    return null;
  }
};

export const markReservationAsCompleted = async (
  reservationId: string,
): Promise<Reservation | null> => {
  try {
    const response = await fetch(
      `${BACKEND_VIP1_URL}/api/reservations/${reservationId}/completed`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
      },
    );

    if (!response.ok) {
      throw new Error(
        `Backend VIP1 returned ${response.status}: ${response.statusText}`,
      );
    }

    const data = await response.json();
    return data.data || null;
  } catch (error) {
    logger.error("Error marking reservation as completed in VIP1:", error);
    return null;
  }
};

export const updateReservation = async (
  reservationId: string,
  updates: Partial<Reservation>,
): Promise<Reservation | null> => {
  try {
    const response = await fetch(
      `${BACKEND_VIP1_URL}/api/reservations/${reservationId}`,
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(updates),
      },
    );

    if (!response.ok) {
      throw new Error(
        `Backend VIP1 returned ${response.status}: ${response.statusText}`,
      );
    }

    const data = await response.json();
    return data.data || null;
  } catch (error) {
    logger.error("Error updating reservation in VIP1:", error);
    return null;
  }
};
