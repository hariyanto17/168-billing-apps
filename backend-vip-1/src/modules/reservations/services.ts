import { prisma } from "../../utils/prisma";
import {
  CreateReservationDto,
  UpdateReservationDto,
  ReservationQuery,
  ReservationResponse,
} from "./reservation.dto";

export const createReservationService = async (
  data: CreateReservationDto,
): Promise<ReservationResponse> => {
  const endTime = (data.startTime + data.totalHours) % 24;

  const reservation = await prisma.reservations.create({
    data: {
      ...data,
      endTime,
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

  if (query?.tableNumber) {
    where.tableNumber = query.tableNumber;
  }

  if (query?.date) {
    const date = new Date(query.date);
    const startOfDay = new Date(date.setHours(0, 0, 0, 0));
    const endOfDay = new Date(date.setHours(23, 59, 59, 999));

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
  });

  return reservations as ReservationResponse[];
};

export const getReservationByIdService = async (
  id: string,
): Promise<ReservationResponse | null> => {
  const reservation = await prisma.reservations.findUnique({
    where: { id },
  });

  return (reservation as ReservationResponse) || null;
};

export const updateReservationService = async (
  id: string,
  data: UpdateReservationDto,
): Promise<ReservationResponse> => {
  let updateData: any = data;

  if (data.totalHours) {
    const reservation = await prisma.reservations.findUnique({
      where: { id },
      select: { startTime: true },
    });

    if (reservation) {
      updateData.endTime = (reservation.startTime + data.totalHours) % 24;
    }
  }

  const reservation = await prisma.reservations.update({
    where: { id },
    data: updateData,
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
