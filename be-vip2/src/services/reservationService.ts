// backend/src/services/reservationService.ts
import { Reservation } from "@shared-types/index";
import vipBackendApi from "../utils/axios";
import { logger } from "./logger";



export const getActiveReservations = async (): Promise<Reservation[]> => {
  try {
    // Note: vipBackendApi baseURL already includes /api, so use /reservations/active
    const response = await vipBackendApi.get("/reservations/active");
    console.log('response', response)
    return response.data.data || [];
  } catch (error) {
    logger.error("Error fetching active reservations from VIP1:", error);
    return [];
  }
};

export const createReservation = async (
  reservation: Omit<Reservation, "id" | "createdAt" | "updatedAt" | "status">,
): Promise<Reservation | null> => {
  try {
    // Note: vipBackendApi baseURL already includes /api
    const response = await vipBackendApi.post("/reservations", reservation);
    return response.data.data || null;
  } catch (error) {
    logger.error("Error creating reservation in VIP1:", error);
    return null;
  }
};

export const markReservationAsActive = async (
  reservationId: string,
): Promise<Reservation | null> => {
  try {
    // Note: vipBackendApi baseURL already includes /api
    const response = await vipBackendApi.patch(
      `/reservations/${reservationId}/active`,
    );
    return response.data.data || null;
  } catch (error) {
    logger.error("Error marking reservation as active in VIP1:", error);
    return null;
  }
};

export const markReservationAsCompleted = async (
  reservationId: string,
): Promise<Reservation | null> => {
  try {
    // Note: vipBackendApi baseURL already includes /api
    const response = await vipBackendApi.patch(
      `/reservations/${reservationId}/completed`,
    );
    return response.data.data || null;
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
    const response = await vipBackendApi.put(
      `/api/reservations/${reservationId}`,
      updates,
    );
    return response.data.data || null;
  } catch (error) {
    logger.error("Error updating reservation in VIP1:", error);
    return null;
  }
};
