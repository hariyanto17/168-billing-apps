// backend-vip-1/src/modules/reservations/index.ts

export { default as reservationRouter } from "./router";
export type {
  CreateReservationDto,
  UpdateReservationDto,
  ReservationQuery,
  ReservationResponse,
} from "./reservation.dto";
