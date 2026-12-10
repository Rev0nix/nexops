import pino from "pino";
import { config } from "../config/env.js";

export const logger = pino({
  name: "nexops-api",
  level: config.NODE_ENV === "test" ? "silent" : config.LOG_LEVEL,
  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      "*.token",
      "*.password",
      "*.secret"
    ],
    censor: "[REDACTED]"
  },
  base: {
    service: "nexops-backend",
    version: config.APP_VERSION,
    env: config.NODE_ENV
  }
});
