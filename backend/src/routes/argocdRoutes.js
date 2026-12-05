import { Router } from "express";
import {
  getArgoCdApplication,
  getArgoCdStatus,
  listArgoCdApplications
} from "../services/argocdService.js";

const router = Router();

router.get("/status", async (_req, res, next) => {
  try {
    const status = await getArgoCdStatus();
    res.status(200).json({
      timestamp: new Date().toISOString(),
      ...status
    });
  } catch (err) {
    next(err);
  }
});

router.get("/applications", async (_req, res, next) => {
  try {
    const payload = await listArgoCdApplications();
    res.status(200).json({
      timestamp: new Date().toISOString(),
      ...payload
    });
  } catch (err) {
    next(err);
  }
});

router.get("/applications/:name", async (req, res, next) => {
  try {
    const payload = await getArgoCdApplication(req.params.name);
    res.status(200).json({
      timestamp: new Date().toISOString(),
      ...payload
    });
  } catch (err) {
    next(err);
  }
});

export default router;
