-- name: UpsertWorkspaceGitHubIntegration :one
INSERT INTO workspace_github_integrations (workspace_id, token_encrypted, github_login, github_avatar_url, connected_by, updated_at)
VALUES ($1, $2, $3, $4, $5, now())
ON CONFLICT (workspace_id)
DO UPDATE SET
    token_encrypted = EXCLUDED.token_encrypted,
    github_login = EXCLUDED.github_login,
    github_avatar_url = EXCLUDED.github_avatar_url,
    connected_by = EXCLUDED.connected_by,
    updated_at = now()
RETURNING *;

-- name: GetWorkspaceGitHubIntegration :one
SELECT * FROM workspace_github_integrations
WHERE workspace_id = $1;

-- name: DeleteWorkspaceGitHubIntegration :exec
DELETE FROM workspace_github_integrations
WHERE workspace_id = $1;

-- name: LinkProjectGitHub :one
UPDATE projects
SET github_owner = $2,
    github_repo = $3,
    github_project_id = $4,
    github_project_title = $5,
    updated_at = now()
WHERE id = $1
RETURNING *;

-- name: MarkProjectGitHubSynced :exec
UPDATE projects
SET github_last_synced_at = now(),
    updated_at = now()
WHERE id = $1;

-- name: GetTaskByGitHubIssue :one
SELECT * FROM tasks
WHERE project_id = $1 AND github_issue_number = $2;

-- name: UpsertTaskFromGitHub :one
INSERT INTO tasks (
    project_id, title, description, status, position,
    started_at, completed_at, created_by,
    github_issue_number, github_issue_url, github_node_id
)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
ON CONFLICT (project_id, github_issue_number) WHERE github_issue_number IS NOT NULL
DO UPDATE SET
    title = EXCLUDED.title,
    description = EXCLUDED.description,
    status = EXCLUDED.status,
    completed_at = CASE
        WHEN EXCLUDED.status = 'completed' AND tasks.completed_at IS NULL THEN now()
        WHEN EXCLUDED.status <> 'completed' THEN NULL
        ELSE tasks.completed_at
    END,
    github_issue_url = EXCLUDED.github_issue_url,
    github_node_id = EXCLUDED.github_node_id,
    updated_at = now()
RETURNING *;

-- name: SetTaskGitHubLink :exec
UPDATE tasks
SET github_issue_number = $2,
    github_issue_url = $3,
    github_node_id = $4,
    updated_at = now()
WHERE id = $1;
