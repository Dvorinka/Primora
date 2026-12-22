-- name: CreateAuditLog :one
INSERT INTO core.audit_logs (
  organization_id,
  project_id,
  actor_user_id,
  actor_api_key_id,
  action,
  resource_type,
  resource_id,
  metadata,
  request_id
) VALUES (
  $1,
  $2,
  $3,
  $4,
  $5,
  $6,
  $7,
  $8,
  $9
)
RETURNING *;

-- name: ListAuditLogsForProject :many
SELECT
  sqlc.embed(al),
  COALESCE(k.name, u.name, '')::text AS actor_name
FROM core.audit_logs al
LEFT JOIN core.api_keys k ON k.id = al.actor_api_key_id
LEFT JOIN core.users u ON u.id = al.actor_user_id
WHERE al.project_id = sqlc.arg(project_id)
  AND (
    TRIM(sqlc.arg(search)::text) = ''
    OR al.action ILIKE '%' || TRIM(sqlc.arg(search)::text) || '%'
    OR al.resource_type ILIKE '%' || TRIM(sqlc.arg(search)::text) || '%'
    OR al.resource_id ILIKE '%' || TRIM(sqlc.arg(search)::text) || '%'
    OR al.request_id ILIKE '%' || TRIM(sqlc.arg(search)::text) || '%'
    OR al.metadata::text ILIKE '%' || TRIM(sqlc.arg(search)::text) || '%'
  )
  AND (
    TRIM(sqlc.arg(action_prefix)::text) = ''
    OR al.action ILIKE TRIM(sqlc.arg(action_prefix)::text) || '%'
  )
  AND (
    sqlc.arg(actor_type)::text = ''
    OR (sqlc.arg(actor_type)::text = 'api_key' AND al.actor_api_key_id IS NOT NULL)
    OR (sqlc.arg(actor_type)::text = 'user' AND al.actor_user_id IS NOT NULL)
  )
ORDER BY al.created_at DESC
LIMIT sqlc.arg(row_limit)
OFFSET sqlc.arg(row_offset);

-- name: CountAuditLogsForProject :one
SELECT COUNT(*)::BIGINT
FROM core.audit_logs al
WHERE al.project_id = sqlc.arg(project_id)
  AND (
    TRIM(sqlc.arg(search)::text) = ''
    OR al.action ILIKE '%' || TRIM(sqlc.arg(search)::text) || '%'
    OR al.resource_type ILIKE '%' || TRIM(sqlc.arg(search)::text) || '%'
    OR al.resource_id ILIKE '%' || TRIM(sqlc.arg(search)::text) || '%'
    OR al.request_id ILIKE '%' || TRIM(sqlc.arg(search)::text) || '%'
    OR al.metadata::text ILIKE '%' || TRIM(sqlc.arg(search)::text) || '%'
  )
  AND (
    TRIM(sqlc.arg(action_prefix)::text) = ''
    OR al.action ILIKE TRIM(sqlc.arg(action_prefix)::text) || '%'
  )
  AND (
    sqlc.arg(actor_type)::text = ''
    OR (sqlc.arg(actor_type)::text = 'api_key' AND al.actor_api_key_id IS NOT NULL)
    OR (sqlc.arg(actor_type)::text = 'user' AND al.actor_user_id IS NOT NULL)
  );
