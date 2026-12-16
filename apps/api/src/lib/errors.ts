export interface ErrorBody {
  error: string;
  message: string;
  details?: Record<string, string>;
}

export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
    public readonly details?: Record<string, string>
  ) {
    super(message);
    this.name = "AppError";
  }

  toBody(): ErrorBody {
    return {
      error: this.code,
      message: this.message,
      ...(this.details && { details: this.details }),
    };
  }
}

export const notFound = (message: string) =>
  new AppError(404, "NOT_FOUND", message);

export const validationError = (details: Record<string, string>) =>
  new AppError(
    400,
    "VALIDATION_ERROR",
    "Alguns campos estão inválidos. Verifique e tente novamente.",
    details
  );

export const conflict = (message: string, details?: Record<string, string>) =>
  new AppError(409, "CONFLICT", message, details);

export const unauthorized = (message = "Faça login para continuar.") =>
  new AppError(401, "UNAUTHORIZED", message);

export const forbidden = (message: string) => new AppError(403, "FORBIDDEN", message);

export const serviceUnavailable = (message: string) =>
  new AppError(503, "SERVICE_UNAVAILABLE", message);
