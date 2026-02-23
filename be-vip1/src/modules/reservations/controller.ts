import { NextFunction, Request, Response } from "express";
import { AppError } from "../../utils/errorHandler";
import { responseHandler } from "../../utils/responeHandler";
import {
  CreateReservationDto,
  UpdateReservationDto,
  ReservationQuery,
} from "./reservation.dto";
import {
  createReservationService,
  getAllReservationsService,
  getReservationByIdService,
  updateReservationService,
  cancelReservationService,
  deleteReservationService,
  getActiveReservationsService,
  markReservationAsActiveService,
  markReservationAsCompletedService,
} from "./services";

export const createReservation = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const data: CreateReservationDto = req.body;
    console.log('data', data)

    const reservation = await createReservationService(data);
    console.log('reservation', reservation)
    return responseHandler.created(
      res,
      reservation,
      "Berhasil membuat reservasi baru",
    );
  } catch (error) {
    next(error);
  }
};

export const getAllReservations = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const query: ReservationQuery = {
      status: req.query.status as string,
      date: req.query.date as string,
      createBy: req.query.createBy as string,
      tableId: req.query.tableId as string,
    };

    const reservations = await getAllReservationsService(query);
    return responseHandler.ok(
      res,
      reservations,
      "Berhasil mengambil reservasi",
    );
  } catch (error) {
    next(error);
  }
};

export const getActiveReservations = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const reservations = await getActiveReservationsService();
    return responseHandler.ok(
      res,
      reservations,
      "Berhasil mengambil reservasi aktif",
    );
  } catch (error) {
    next(error);
  }
};

export const getReservationById = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const reservation = await getReservationByIdService(
      req.params.id as string,
    );

    if (!reservation) {
      return res.status(404).json({
        success: false,
        message: "Reservation not found",
      });
    }

    return responseHandler.ok(res, reservation, "Berhasil mengambil reservasi");
  } catch (error) {
    next(error);
  }
};

export const updateReservation = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const data: UpdateReservationDto = req.body;
    const reservation = await updateReservationService(
      req.params.id as string,
      data,
    );

    return responseHandler.ok(res, reservation, "Berhasil mengubah reservasi");
  } catch (error) {
    next(error);
  }
};

export const cancelReservation = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const reservation = await cancelReservationService(req.params.id as string);
    return responseHandler.ok(
      res,
      reservation,
      "Berhasil membatalkan reservasi",
    );
  } catch (error) {
    next(error);
  }
};

export const deleteReservation = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    await deleteReservationService(req.params.id as string);
    return responseHandler.ok(
      res,
      null,
      "Berhasil menghapus reservasi",
    );
  } catch (error) {
    next(error);
  }
};

export const markReservationAsActive = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const reservation = await markReservationAsActiveService(
      req.params.id as string,
    );

    return responseHandler.ok(
      res,
      reservation,
      "Berhasil mengaktifkan reservasi",
    );
  } catch (error) {
    next(error);
  }
};

export const markReservationAsCompleted = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const reservation = await markReservationAsCompletedService(
      req.params.id as string,
    );

    return responseHandler.ok(
      res,
      reservation,
      "Berhasil menyelesaikan reservasi",
    );
  } catch (error) {
    next(error);
  }
};
