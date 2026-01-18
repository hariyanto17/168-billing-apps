import { Request } from "express";

export interface RelayControllerRequest extends Request {
  body: {
    relayNumber: number;
    turnOn: boolean;
  };
}
