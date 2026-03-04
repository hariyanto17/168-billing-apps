import { Request } from "express";
import { RelayControlRequest } from "@shared-types/index";

export interface ControlRequest extends Request {
    body: RelayControlRequest;
}
