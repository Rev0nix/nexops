import { Router } from "express";
import activityRoutes from "./activityRoutes.js";
import argocdRoutes from "./argocdRoutes.js";
import deploymentsRoutes from "./deploymentsRoutes.js";
import dockerRoutes from "./dockerRoutes.js";
import infrastructureRoutes from "./infrastructureRoutes.js";
import integrationsRoutes from "./integrationsRoutes.js";
import kubernetesRoutes from "./kubernetesRoutes.js";
import monitoringRoutes from "./monitoringRoutes.js";
import overviewRoutes from "./overviewRoutes.js";
import pipelinesRoutes from "./pipelinesRoutes.js";
import servicesRoutes from "./servicesRoutes.js";

const apiV1Router = Router();

apiV1Router.use("/overview", overviewRoutes);
apiV1Router.use("/services", servicesRoutes);
apiV1Router.use("/pipelines", pipelinesRoutes);
apiV1Router.use("/deployments", deploymentsRoutes);
apiV1Router.use("/docker", dockerRoutes);
apiV1Router.use("/kubernetes", kubernetesRoutes);
apiV1Router.use("/argocd", argocdRoutes);
apiV1Router.use("/monitoring", monitoringRoutes);
apiV1Router.use("/infrastructure", infrastructureRoutes);
apiV1Router.use("/activity", activityRoutes);
apiV1Router.use("/integrations", integrationsRoutes);

export default apiV1Router;
