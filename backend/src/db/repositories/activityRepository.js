import { query } from "../pool.js";

export async function recordActivityEvent(
  {
    category,
    severity = "info",
    title,
    message,
    actor = "system",
    serviceId = null,
    metadata = {}
  },
  client = null
) {
  const res = await query(
    `INSERT INTO activity_events (category, severity, title, message, actor, service_id, metadata)
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
     RETURNING id, category, severity, title, message, actor, service_id AS "serviceId", metadata, created_at AS "createdAt"`,
    [category, severity, title, message, actor, serviceId, JSON.stringify(metadata)],
    client
  );
  return res.rows[0];
}

export async function listActivityEvents({
  category,
  severity,
  limit = 30,
  offset = 0
} = {}) {
  const conditions = [];
  const params = [];

  if (category) {
    params.push(category);
    conditions.push(`a.category = $${params.length}`);
  }
  if (severity) {
    params.push(severity);
    conditions.push(`a.severity = $${params.length}`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const countRes = await query(
    `SELECT COUNT(*)::int AS total FROM activity_events a ${whereClause}`,
    params
  );

  const listParams = [...params, limit, offset];
  const rowsRes = await query(
    `SELECT a.id,
            a.category,
            a.severity,
            a.title,
            a.message,
            a.actor,
            a.service_id AS "serviceId",
            s.name AS "serviceName",
            a.metadata,
            a.created_at AS "createdAt"
     FROM activity_events a
     LEFT JOIN services s ON s.id = a.service_id
     ${whereClause}
     ORDER BY a.created_at DESC
     LIMIT $${listParams.length - 1} OFFSET $${listParams.length}`,
    listParams
  );

  return {
    items: rowsRes.rows,
    total: countRes.rows[0]?.total || 0
  };
}
