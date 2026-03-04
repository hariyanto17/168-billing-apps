import { NextFunction, Request, Response } from "express";
import Joi from "joi";
import { responseHandler } from "./responeHandler";
import { cleanJoiErrorMesage } from "./cleanJoiErrorMessage";

type validateRequestType = "body" | "query" | "params";

export const validateRequest =
    (shema: Joi.ObjectSchema, type: validateRequestType = "body") =>
        (request: Request, _: Response, next: NextFunction) => {
            const value =
                type === "body"
                    ? request.body
                    : type === "query"
                        ? request.query
                        : request.params;
            const { error } = shema.validate(value);
            if (error) {
                responseHandler.badRequest(next, cleanJoiErrorMesage(error));
                return;
            }

            next();
        };
