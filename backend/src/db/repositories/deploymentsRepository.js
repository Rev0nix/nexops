import { AppError } from "../../middleware/errorHandler.js";
import { query, withTransaction } from "../pool.js";
import { recordActivityEvent } from "./activityRepository.js";

export async function listDeployments({
  environment,
  status,
  serviceId,
  limit = 25,
  offset = 0
} = {}) {
  const conditions = [];
  const params = [];

  if (environment) {
    params.push(environment);
    conditions.push(`d.environment = $${params.length}`);
  }
  if (status) {
    params.push(status);
    conditions.push(`d.status = $${params.length}`);
  }
  if (serviceId) {
    params.push(serviceId);
    conditions.push(`d.service_id = $${params.length}`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const countRes = await query(
    `SELECT COUNT(*)::int AS total FROM deployments d ${whereClause}`,
    params
  );

  const listParams = [...params, limit, offset];
  const rowsRes = await query(
    `SELECT d.id,
            d.service_id AS "serviceId",
            s.name AS "serviceName",
            d.environment,
            d.image_tag AS "imageTag",
            d.commit_sha AS "commitSha",
            d.status,
            d.triggered_by AS "triggeredBy",
            d.notes,
            d.created_at AS "createdAt",
            d.updated_at AS "updatedAt"
     FROM deployments d
     INNER JOIN services s ON s.id = d.service_id
     ${whereClause}
     ORDER BY d.created_at DESC
     LIMIT $${listParams.length - 1} OFFSET $${listParams.length}`,
    listParams
  );

  return {
    items: rowsRes.rows,
    total: countRes.rows[0]?.total || 0
  };
}

export async function createDeployment({
  serviceId,
  serviceName,
  environment,
  imageTag,
  commitSha = null,
  status = "succeeded",
  triggeredBy = "api",
  notes = null
}) {
  return withTransaction(async (client) => {
    let resolvedService = null;

    if (serviceId) {
      const sRes = await query(
        "SELECT id, name, environment FROM services WHERE id = $1",
        [serviceId],
        client
      );
      resolvedService = sRes.rows[0] || null;
    } else if (serviceName) {
      const sRes = await query(
        "SELECT id, name, environment FROM services WHERE name = $1 AND environment = $2",
        [serviceName, environment],
        client
      );
      resolvedService = sRes.rows[0] || null;
    }

    if (!resolvedService) {
      throw new AppError(
        "Referenced service was not found for the target environment.",
        {
          statusCode: 404,
          code: "SERVICE_NOT_FOUND"
        }
      );
    }

    const res = await query(
      `INSERT INTO deployments (service_id, environment, image_tag, commit_sha, status, triggered_by, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id,
                 service_id AS "serviceId",
                 environment,
                 image_tag AS "imageTag",
                 commit_sha AS "commitSha",
                 status,
                 triggered_by AS "triggeredBy",
                 notes,
                 created_at AS "createdAt",
                 updated_at AS "updatedAt"`,
      [
        resolvedService.id,
        environment,
        imageTag,
        commitSha,
        status,
        triggeredBy,
        notes
      ],
      client
    );

    const deployment = {
      ...res.rows[0],
      serviceName: resolvedService.name
    };

    await recordActivityEvent(
      {
        category: "deployment",
        severity: status === "failed" ? "error" : "info",
        title: `Deployment ${status}: ${resolvedService.name}`,
        message: `Deployed ${resolvedService.name} (${imageTag}) to ${environment} with status "${status}".`,
        actor: triggeredBy,
        serviceId: resolvedService.id,
        metadata: {
          deploymentId: deployment.id,
          environment,
          imageTag,
          status
        }
      },
      client
    );

    return deployment;
  });
}
