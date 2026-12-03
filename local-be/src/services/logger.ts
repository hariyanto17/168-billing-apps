import winston from "winston";
import dailyRotateFile from "winston-daily-rotate-file";

// Custom format untuk memastikan error di-serialize dengan benar
const errorFormatter = winston.format((info) => {
  // Jika ada error object di properti
  if (info.error instanceof Error) {
    info.error = {
      message: info.error.message,
      stack: info.error.stack,
      name: info.error.name,
    };
  }

  // Handle jika parameter kedua adalah Error
  if (info[0] instanceof Error) {
    const err = info[0] as Error;
    info.errorMessage = err.message;
    info.errorStack = err.stack;
    delete info[0];
  }

  return info;
});

export const logger = winston.createLogger({
  level: "info",
  format: winston.format.combine(
    winston.format.timestamp({
      format: "YYYY-MM-DD HH:mm:ss",
    }),
    winston.format.errors({ stack: true }),
    errorFormatter(),
    winston.format.json()
  ),
  defaultMeta: { service: "user-service" },
  transports: [
    new dailyRotateFile({
      filename: "logs/error-%DATE%.log",
      datePattern: "YYYY-MM-DD-HH",
      zippedArchive: true,
      maxSize: "20m",
      maxFiles: "14d",
      level: "error",
    }),
    new dailyRotateFile({
      filename: "logs/combined-%DATE%.log",
      datePattern: "YYYY-MM-DD-HH",
      zippedArchive: true,
      maxSize: "20m",
      maxFiles: "14d",
    }),
  ],
});
