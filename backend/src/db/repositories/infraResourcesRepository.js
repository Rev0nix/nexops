import { query, withTransaction } from "../pool.js";
import { recordActivityEvent } from "./activityRepository.js";

export async function listInfraResources({
  provider,
  environment,
  status,
  limit = 50,
  offset = 0
} = {}) {
  const conditions = [];
  const params = [];

  if (provider) {
    params.push(provider);
    conditions.push(`provider = $${params.length}`);
  }
  if (environment) {
    params.push(environment);
    conditions.push(`environment = $${params.length}`);
  }
  if (status) {
    params.push(status);
    conditions.push(`status = $${params.length}`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const countRes = await query(
    `SELECT COUNT(*)::int AS total FROM infra_resources ${whereClause}`,
    params
  );

  const listParams = [...params, limit, offset];
  const rowsRes = await query(
    `SELECT id,
            resource_name AS "resourceName",
            resource_type AS "resourceType",
            provider,
            environment,
            status,
            region,
            metadata,
            created_at AS "createdAt",
            updated_at AS "updatedAt"
     FROM infra_resources
     ${whereClause}
     ORDER BY created_at DESC
     LIMIT $${listParams.length - 1} OFFSET $${listParams.length}`,
    listParams
  );

  return {
    items: rowsRes.rows,
    total: countRes.rows[0]?.total || 0
  };
}

export async function createInfraResource({
  resourceName,
  resourceType,
  provider,
  environment = "development",
  status = "planned",
  region = null,
  metadata = {}
}) {
  return withTransaction(async (client) => {
    const res = await query(
      `INSERT INTO infra_resources (resource_name, resource_type, provider, environment, status, region, metadata)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
       RETURNING id,
                 resource_name AS "resourceName",
                 resource_type AS "resourceType",
                 provider,
                 environment,
                 status,
                 region,
                 metadata,
                 created_at AS "createdAt",
                 updated_at AS "updatedAt"`,
      [
        resourceName,
        resourceType,
        provider,
        environment,
        status,
        region,
        JSON.stringify(metadata)
      ],
      client
    );

    const resource = res.rows[0];

    await recordActivityEvent(
      {
        category: "infrastructure",
        severity: status === "degraded" ? "warning" : "info",
        title: `Infra resource tracked: ${resource.resourceName}`,
        message: `Tracked ${resource.provider} ${resource.resourceType} "${resource.resourceName}" (${resource.status}).`,
        actor: "terraform-tracker",
        metadata: { provider, environment, status }
      },
      client
    );

    return resource;
  });
}
