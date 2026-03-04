import Joi from "joi";

export const cleanJoiErrorMesage = (error: Joi.ValidationError) => {
  if (error.isJoi) {
    const { details } = error;
    const message = details.map((i) => i.message.replace(/"/g, "")).join(",");
    return message;
  }

  return error.message;
};
