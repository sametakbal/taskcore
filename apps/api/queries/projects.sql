-- name: CreateProject :one
INSERT INTO projects (workspace_id, title, description, goal_date, created_by)
VALUES ($1, $2, $3, $4, $5)
RETURNING *;

-- name: ListWorkspaceProjects :many
SELECT p.id, p.workspace_id, p.title, p.description, p.goal_date, p.created_by, p.created_at, p.updated_at,
       p.github_owner, p.github_repo, p.github_project_id, p.github_project_title, p.github_last_synced_at,
       p.jira_project_key, p.jira_project_name, p.jira_last_synced_at,
       count(t.id) AS total_tasks,
       count(t.id) FILTER (WHERE t.status = 'completed') AS completed_tasks
FROM projects p
LEFT JOIN tasks t ON t.project_id = p.id
WHERE p.workspace_id = $1
GROUP BY p.id
ORDER BY p.created_at ASC;

-- name: GetProjectByID :one
SELECT * FROM projects WHERE id = $1;

-- name: UpdateProject :one
UPDATE projects
SET title = $2,
    description = $3,
    goal_date = $4,
    updated_at = now()
WHERE id = $1
RETURNING *;

-- name: DeleteProject :exec
DELETE FROM projects WHERE id = $1;

-- name: ListUserProjectProgress :many
SELECT p.id, p.workspace_id, w.name AS workspace_name, w.color AS workspace_color,
       p.title, p.description, p.goal_date,
       count(t.id) AS total_tasks,
       count(t.id) FILTER (WHERE t.status = 'completed') AS completed_tasks,
       count(t.id) FILTER (WHERE t.status = 'in_progress') AS in_progress_tasks,
       count(t.id) FILTER (WHERE t.status = 'review') AS review_tasks,
       count(t.id) FILTER (WHERE t.status = 'todo') AS todo_tasks
FROM projects p
JOIN workspaces w ON w.id = p.workspace_id
JOIN workspace_members wm ON wm.workspace_id = w.id
LEFT JOIN tasks t ON t.project_id = p.id
WHERE wm.user_id = $1 AND wm.status = 'accepted'
GROUP BY p.id, w.name, w.color
ORDER BY p.created_at DESC;
