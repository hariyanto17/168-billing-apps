// backend-vip-1/src/modules/reservations/index.ts

export { default as reservationRouter } from "./reservation.controller";
export { ReservationService } from "./reservation.service";
export type {
  CreateReservationDto,
  UpdateReservationDto,
  ReservationQuery,
  ReservationResponse,
} from "./reservation.dto";
