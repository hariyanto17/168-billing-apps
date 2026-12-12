type ErrorRecord = Record<string, unknown>;

const isRecord = (value: unknown): value is ErrorRecord =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isSafeIdentifier = (value: unknown): value is string =>
  typeof value === "string" &&
  value.length <= 128 &&
  /^[A-Za-z0-9_.$-]+$/.test(value);

const postgresMessages: Record<string, string> = {
  "22P02": "Invalid text representation.",
  "22001": "String value exceeds the database column limit.",
  "22003": "Numeric value is outside the database column range.",
  "23502": "A required database value is missing.",
  "23503": "A foreign-key constraint was violated.",
  "23505": "A unique database constraint was violated.",
  "23514": "A database check constraint was violated.",
  "40001": "The database transaction conflicted with another transaction.",
  "40P01": "The database detected a deadlock.",
  "42P01": "A referenced database table does not exist.",
  "42703": "A referenced database column does not exist.",
};

const postgresKindMessages: Record<string, string> = {
  DatabaseNotReachable: "The PostgreSQL database could not be reached.",
  ForeignKeyConstraintViolation: "A foreign-key constraint was violated.",
  InvalidInputValue: "A database value has an invalid format.",
  LengthMismatch: "A value exceeds the database column limit.",
  NullConstraintViolation: "A required database value is missing.",
  TableDoesNotExist: "A referenced database table does not exist.",
  TooManyConnections: "The database connection limit was reached.",
  TransactionWriteConflict: "The database transaction conflicted with another transaction.",
  UniqueConstraintViolation: "A unique database constraint was violated.",
  ValueOutOfRange: "A database value is outside the column range.",
};

const getDriverError = (meta: ErrorRecord): ErrorRecord | undefined => {
  let candidate: unknown = meta.driverAdapterError;
  for (let depth = 0; depth < 3; depth += 1) {
    if (!isRecord(candidate)) return undefined;
    if (isRecord(candidate.cause)) {
      candidate = candidate.cause;
      continue;
    }
    return candidate;
  }
  return undefined;
};

const getDriverIdentifier = (
  driverError: ErrorRecord,
  key: "constraint" | "table" | "column"
): string | undefined => {
  const value = driverError[key];
  if (isSafeIdentifier(value)) return value;
  if (key === "constraint" && isRecord(value)) {
    if (isSafeIdentifier(value.index)) return value.index;
    if (
      Array.isArray(value.fields) &&
      value.fields.length > 0 &&
      value.fields.every(isSafeIdentifier)
    ) {
      return value.fields.join(",");
    }
  }
  return undefined;
};

export const getSafePrismaDetails = (error: unknown): ErrorRecord => {
  if (!isRecord(error)) return {};

  const details: ErrorRecord = {};
  if (typeof error.code === "string") {
    details.prismaCode = error.code.slice(0, 32);
  }
  if (!isRecord(error.meta)) return details;

  for (const key of ["target", "modelName", "field_name", "constraint"]) {
    const value = error.meta[key];
    if (isSafeIdentifier(value)) {
      details[key] = value;
    } else if (
      Array.isArray(value) &&
      value.length > 0 &&
      value.length <= 16 &&
      value.every(isSafeIdentifier)
    ) {
      details[key] = value;
    }
  }

  const driverError = getDriverError(error.meta);
  if (!driverError) return details;

  const sqlState =
    typeof driverError.originalCode === "string" &&
    /^[0-9A-Z]{5}$/.test(driverError.originalCode)
      ? driverError.originalCode
      : typeof driverError.code === "string" &&
          /^[0-9A-Z]{5}$/.test(driverError.code)
        ? driverError.code
        : undefined;
  const driverKind =
    typeof driverError.kind === "string" &&
    Object.hasOwn(postgresKindMessages, driverError.kind)
      ? driverError.kind
      : undefined;

  if (driverError.kind === "postgres" || sqlState || driverKind) {
    details.databaseDriver = "postgres";
    if (driverKind) details.databaseErrorKind = driverKind;
    if (sqlState) {
      details.databaseSqlState = sqlState;
    }
    details.databaseErrorMessage =
      (sqlState && postgresMessages[sqlState]) ||
      (driverKind && postgresKindMessages[driverKind]) ||
      "The PostgreSQL driver reported a database error; raw message withheld.";

    for (const key of ["constraint", "table", "column"] as const) {
      const value = getDriverIdentifier(driverError, key);
      if (value) details[`database${key[0].toUpperCase()}${key.slice(1)}`] = value;
    }
  }

  return details;
};
