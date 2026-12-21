-- name: UpsertWorkspaceJiraIntegration :one
INSERT INTO workspace_jira_integrations (workspace_id, site_url, email, token_encrypted, account_name, avatar_url, connected_by, updated_at)
VALUES ($1, $2, $3, $4, $5, $6, $7, now())
ON CONFLICT (workspace_id)
DO UPDATE SET
    site_url = EXCLUDED.site_url,
    email = EXCLUDED.email,
    token_encrypted = EXCLUDED.token_encrypted,
    account_name = EXCLUDED.account_name,
    avatar_url = EXCLUDED.avatar_url,
    connected_by = EXCLUDED.connected_by,
    updated_at = now()
RETURNING *;

-- name: GetWorkspaceJiraIntegration :one
SELECT * FROM workspace_jira_integrations
WHERE workspace_id = $1;

-- name: DeleteWorkspaceJiraIntegration :exec
DELETE FROM workspace_jira_integrations
WHERE workspace_id = $1;

-- name: LinkProjectJira :one
UPDATE projects
SET jira_project_key = $2,
    jira_project_name = $3,
    updated_at = now()
WHERE id = $1
RETURNING *;

-- name: MarkProjectJiraSynced :exec
UPDATE projects
SET jira_last_synced_at = now(),
    updated_at = now()
WHERE id = $1;

-- name: GetTaskByJiraIssue :one
SELECT * FROM tasks
WHERE project_id = $1 AND jira_issue_key = $2;

-- name: UpsertTaskFromJira :one
INSERT INTO tasks (
    project_id, title, description, status, position, due_date,
    started_at, completed_at, created_by,
    jira_issue_key, jira_issue_url
)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
ON CONFLICT (project_id, jira_issue_key) WHERE jira_issue_key IS NOT NULL
DO UPDATE SET
    title = EXCLUDED.title,
    description = EXCLUDED.description,
    status = EXCLUDED.status,
    due_date = EXCLUDED.due_date,
    completed_at = CASE
        WHEN EXCLUDED.status = 'completed' AND tasks.completed_at IS NULL THEN now()
        WHEN EXCLUDED.status <> 'completed' THEN NULL
        ELSE tasks.completed_at
    END,
    jira_issue_url = EXCLUDED.jira_issue_url,
    updated_at = now()
RETURNING *;
