import { prisma } from "../../utils/prisma";
import { startOfMakassarDay, endOfMakassarDay } from "../../../../shared/utils/timezone";
import {
  CreateReservationDto,
  UpdateReservationDto,
  ReservationQuery,
  ReservationResponse,
} from "./reservation.dto";

export const createReservationService = async (
  data: CreateReservationDto,
): Promise<ReservationResponse> => {
  const reservation = await prisma.reservations.create({
    data: {
      ...data,
      status: "pending",
    },
  });
  return reservation as ReservationResponse;
};

export const getAllReservationsService = async (
  query?: ReservationQuery,
): Promise<ReservationResponse[]> => {
  const where: any = {};

  if (query?.status) {
    where.status = query.status;
  }

  if (query?.createBy) {
    where.createBy = query.createBy;
  }

  if (query?.tableId) {
    where.tableId = query.tableId;
  }

  if (query?.date) {
    const startOfDay = startOfMakassarDay(query.date);
    const endOfDay = endOfMakassarDay(query.date)
    where.createdAt = {
      gte: startOfDay,
      lte: endOfDay,
    };
  }

  const reservations = await prisma.reservations.findMany({
    where,
    orderBy: {
      startTime: "asc",
    },
    include: {
      table: true
    }
  });

  return reservations as ReservationResponse[];
};

export const getReservationByIdService = async (
  id: string,
): Promise<ReservationResponse | null> => {
  const reservation = await prisma.reservations.findUnique({
    where: { id },
    include: {
      table: true
    }
  });

  return (reservation as ReservationResponse) || null;
};

export const updateReservationService = async (
  id: string,
  data: UpdateReservationDto,
): Promise<ReservationResponse> => {
  const reservation = await prisma.reservations.update({
    where: { id },
    data,

  });
  return reservation as ReservationResponse;
};

export const cancelReservationService = async (
  id: string,
): Promise<ReservationResponse> => {
  const reservation = await prisma.reservations.update({
    where: { id },
    data: { status: "cancelled" },

  });

  return reservation as ReservationResponse;
};

export const getActiveReservationsService = async (): Promise<
  ReservationResponse[]
> => {
  const reservations = await prisma.reservations.findMany({
    where: {
      status: {
        in: ["pending", "active"],
      },
    },
    orderBy: {
      startTime: "asc",
    },
  });

  return reservations as ReservationResponse[];
};

export const markReservationAsActiveService = async (
  id: string,
): Promise<ReservationResponse> => {
  const reservation = await prisma.reservations.update({
    where: { id },
    data: { status: "active" },
  });

  return reservation as ReservationResponse;
};

export const markReservationAsCompletedService = async (
  id: string,
): Promise<ReservationResponse> => {
  const reservation = await prisma.reservations.update({
    where: { id },
    data: { status: "completed" },
  });

  return reservation as ReservationResponse;
};

export const deleteReservationService = async (id: string): Promise<void> => {
  await prisma.reservations.delete({
    where: { id },
  });
};
