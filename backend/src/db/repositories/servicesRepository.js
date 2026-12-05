import { query, withTransaction } from "../pool.js";
import { recordActivityEvent } from "./activityRepository.js";

export async function listServices({
  environment,
  status,
  limit = 25,
  offset = 0
} = {}) {
  const conditions = [];
  const params = [];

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
    `SELECT COUNT(*)::int AS total FROM services ${whereClause}`,
    params
  );

  const listParams = [...params, limit, offset];
  const rowsRes = await query(
    `SELECT id,
            name,
            environment,
            owner,
            repository_url AS "repositoryUrl",
            status,
            description,
            created_at AS "createdAt",
            updated_at AS "updatedAt"
     FROM services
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

export async function getServiceById(id) {
  const res = await query(
    `SELECT id,
            name,
            environment,
            owner,
            repository_url AS "repositoryUrl",
            status,
            description,
            created_at AS "createdAt",
            updated_at AS "updatedAt"
     FROM services
     WHERE id = $1`,
    [id]
  );
  return res.rows[0] || null;
}

export async function createService({
  name,
  environment = "development",
  owner = "platform-team",
  repositoryUrl = null,
  status = "active",
  description = null
}) {
  return withTransaction(async (client) => {
    const res = await query(
      `INSERT INTO services (name, environment, owner, repository_url, status, description)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id,
                 name,
                 environment,
                 owner,
                 repository_url AS "repositoryUrl",
                 status,
                 description,
                 created_at AS "createdAt",
                 updated_at AS "updatedAt"`,
      [name, environment, owner, repositoryUrl, status, description],
      client
    );

    const service = res.rows[0];

    await recordActivityEvent(
      {
        category: "service",
        severity: "info",
        title: `Service registered: ${service.name}`,
        message: `Registered service "${service.name}" in ${service.environment} (owner: ${service.owner}).`,
        actor: service.owner,
        serviceId: service.id,
        metadata: { environment: service.environment }
      },
      client
    );

    return service;
  });
}
