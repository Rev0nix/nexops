import {
  activeRequestsGauge,
  httpErrorsTotal,
  httpRequestDurationSeconds,
  httpRequestsTotal
} from "../services/metricsService.js";

export function metricsMiddleware(req, res, next) {
  if (req.path === "/metrics") {
    return next();
  }

  const endTimer = httpRequestDurationSeconds.startTimer();
  activeRequestsGauge.inc();

  res.on("finish", () => {
    activeRequestsGauge.dec();
    const route = req.route?.path
      ? `${req.baseUrl || ""}${req.route.path}`
      : req.path === "/health" || req.path === "/ready"
        ? req.path
        : "unmatched";
    const labels = {
      method: req.method,
      route,
      status_code: String(res.statusCode)
    };

    httpRequestsTotal.inc(labels);
    if (res.statusCode >= 400) {
      httpErrorsTotal.inc(labels);
    }
    endTimer(labels);
  });

  next();
}
