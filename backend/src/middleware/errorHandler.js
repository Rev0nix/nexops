import { ZodError } from "zod";
import { logger } from "../services/logger.js";

export class AppError extends Error {
  constructor(message, { statusCode = 500, code = "INTERNAL_ERROR", details = null } = {}) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function errorHandler(err, req, res, _next) {
  if (err instanceof ZodError) {
    return res.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: "Request validation failed",
        details: err.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message
        }))
      }
    });
  }

  if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
    return res.status(400).json({
      error: {
        code: "INVALID_JSON",
        message: "Malformed JSON request body"
      }
    });
  }

  const statusCode = err.statusCode || 500;
  const code = err.code || (statusCode >= 500 ? "INTERNAL_ERROR" : "REQUEST_ERROR");

  if (statusCode >= 500) {
    logger.error(
      {
        err,
        method: req.method,
        path: req.originalUrl,
        requestId: req.id
      },
      "Unhandled server error"
    );
  } else {
    logger.warn(
      {
        code,
        statusCode,
        method: req.method,
        path: req.originalUrl,
        requestId: req.id
      },
      err.message
    );
  }

  return res.status(statusCode).json({
    error: {
      code,
      message: statusCode >= 500 ? "Internal server error" : err.message,
      ...(err.details ? { details: err.details } : {})
    }
  });
}
