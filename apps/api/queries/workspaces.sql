-- name: CreateWorkspace :one
INSERT INTO workspaces (name, slug, icon, color, is_private, owner_id)
VALUES ($1, $2, $3, $4, $5, $6)
RETURNING *;

-- name: UpsertWorkspaceMember :exec
INSERT INTO workspace_members (workspace_id, user_id, role, status, invited_by)
VALUES ($1, $2, $3, $4, $5)
ON CONFLICT (workspace_id, user_id)
DO UPDATE SET role = EXCLUDED.role, status = EXCLUDED.status;

-- name: ListUserWorkspaces :many
SELECT w.id, w.name, w.slug, w.icon, w.color, w.is_private, w.owner_id, w.created_at,
       wm.role AS member_role,
       (SELECT count(*) FROM workspace_members m WHERE m.workspace_id = w.id AND m.status = 'accepted') AS member_count
FROM workspaces w
JOIN workspace_members wm ON wm.workspace_id = w.id
WHERE wm.user_id = $1 AND wm.status = 'accepted'
ORDER BY w.created_at ASC;

-- name: GetWorkspaceByID :one
SELECT * FROM workspaces WHERE id = $1;

-- name: GetWorkspaceMember :one
SELECT * FROM workspace_members
WHERE workspace_id = $1 AND user_id = $2;

-- name: ListWorkspaceMembers :many
SELECT u.id, u.full_name, u.username, u.email, u.about, u.avatar_color,
       wm.role, wm.status, wm.joined_at
FROM workspace_members wm
JOIN users u ON u.id = wm.user_id
WHERE wm.workspace_id = $1
ORDER BY
  CASE wm.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END,
  u.full_name ASC;

-- name: ListPendingInvitations :many
SELECT w.id AS workspace_id, w.name AS workspace_name, w.color AS workspace_color,
       wm.role, wm.joined_at AS invited_at,
       COALESCE(inv.full_name, '') AS invited_by_name
FROM workspace_members wm
JOIN workspaces w ON w.id = wm.workspace_id
LEFT JOIN users inv ON inv.id = wm.invited_by
WHERE wm.user_id = $1 AND wm.status = 'pending'
ORDER BY wm.joined_at DESC;

-- name: AcceptWorkspaceInvitation :execrows
UPDATE workspace_members
SET status = 'accepted'
WHERE workspace_id = $1 AND user_id = $2 AND status = 'pending';

-- name: RemoveWorkspaceMember :execrows
DELETE FROM workspace_members
WHERE workspace_id = $1 AND user_id = $2;

-- name: UpdateWorkspace :one
UPDATE workspaces
SET name = $2, color = $3, is_private = $4
WHERE id = $1
RETURNING *;

-- name: DeleteWorkspace :exec
DELETE FROM workspaces WHERE id = $1;

-- name: CreateActivityLog :exec
INSERT INTO activity_logs (workspace_id, project_id, actor_id, action, entity_title)
VALUES ($1, $2, $3, $4, $5);

-- name: ListWorkspaceActivity :many
SELECT a.id, a.workspace_id, a.project_id, a.action, a.entity_title, a.created_at,
       u.id AS actor_id, u.full_name AS actor_name, u.avatar_color AS actor_avatar_color
FROM activity_logs a
JOIN users u ON u.id = a.actor_id
WHERE a.workspace_id = $1
ORDER BY a.created_at DESC
LIMIT 30;
