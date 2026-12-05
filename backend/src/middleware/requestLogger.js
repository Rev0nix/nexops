import crypto from "node:crypto";
import { logger } from "../services/logger.js";

export function requestLogger(req, res, next) {
  const start = process.hrtime.bigint();
  req.id = req.headers["x-request-id"] || crypto.randomUUID();
  res.setHeader("X-Request-Id", req.id);

  res.on("finish", () => {
    const durationMs = Number(process.hrtime.bigint() - start) / 1_000_000;
    const logPayload = {
      requestId: req.id,
      method: req.method,
      path: req.originalUrl,
      statusCode: res.statusCode,
      durationMs: Number(durationMs.toFixed(2))
    };

    if (res.statusCode >= 500) {
      logger.error(logPayload, "HTTP request completed with server error");
    } else if (res.statusCode >= 400) {
      logger.warn(logPayload, "HTTP request completed with client error");
    } else if (req.originalUrl !== "/health") {
      logger.info(logPayload, "HTTP request completed");
    }
  });

  next();
}
