-- name: CreateTask :one
INSERT INTO tasks (project_id, title, description, status, position, due_date, started_at, completed_at, created_by)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
RETURNING *;

-- name: GetNextTaskPosition :one
SELECT COALESCE(MAX(position), -1) + 1 AS next_pos
FROM tasks
WHERE project_id = $1 AND status = $2;

-- name: ListProjectTasks :many
SELECT t.id, t.project_id, t.title, t.description, t.status, t.position,
       t.due_date, t.started_at, t.completed_at, t.created_by, t.created_at, t.updated_at,
       t.github_issue_number, t.github_issue_url, t.github_node_id,
       t.jira_issue_key, t.jira_issue_url,
       (SELECT count(*) FROM task_subtasks s WHERE s.task_id = t.id) AS subtask_total,
       (SELECT count(*) FROM task_subtasks s WHERE s.task_id = t.id AND s.is_completed) AS subtask_completed,
       (SELECT count(*) FROM task_comments c WHERE c.task_id = t.id) AS comment_count
FROM tasks t
WHERE t.project_id = $1
ORDER BY t.position ASC, t.created_at ASC;

-- name: ListMyTasks :many
SELECT t.id, t.project_id, p.title AS project_title, w.id AS workspace_id, w.name AS workspace_name,
       t.title, t.description, t.status, t.position, t.due_date, t.created_at,
       (SELECT count(*) FROM task_subtasks s WHERE s.task_id = t.id) AS subtask_total,
       (SELECT count(*) FROM task_subtasks s WHERE s.task_id = t.id AND s.is_completed) AS subtask_completed
FROM tasks t
JOIN projects p ON p.id = t.project_id
JOIN workspaces w ON w.id = p.workspace_id
JOIN workspace_members wm ON wm.workspace_id = w.id AND wm.user_id = $1 AND wm.status = 'accepted'
LEFT JOIN task_assignees ta ON ta.task_id = t.id AND ta.user_id = $1
WHERE ta.user_id = $1 OR t.created_by = $1
ORDER BY t.due_date ASC NULLS LAST, t.created_at DESC;

-- name: GetTaskByID :one
SELECT * FROM tasks WHERE id = $1;

-- name: UpdateTask :one
UPDATE tasks
SET title = $2,
    description = $3,
    status = $4,
    due_date = $5,
    started_at = $6,
    completed_at = $7,
    updated_at = now()
WHERE id = $1
RETURNING *;

-- name: UpdateTaskMove :one
UPDATE tasks
SET status = $2,
    position = $3,
    started_at = $4,
    completed_at = $5,
    updated_at = now()
WHERE id = $1
RETURNING *;

-- name: DeleteTask :exec
DELETE FROM tasks WHERE id = $1;

-- name: ListProjectTaskAssignees :many
SELECT ta.task_id, u.id, u.full_name, u.username, u.avatar_color
FROM task_assignees ta
JOIN tasks t ON t.id = ta.task_id
JOIN users u ON u.id = ta.user_id
WHERE t.project_id = $1
ORDER BY ta.assigned_at ASC;

-- name: ListTaskAssignees :many
SELECT u.id, u.full_name, u.username, u.avatar_color
FROM task_assignees ta
JOIN users u ON u.id = ta.user_id
WHERE ta.task_id = $1
ORDER BY ta.assigned_at ASC;

-- name: ClearTaskAssignees :exec
DELETE FROM task_assignees WHERE task_id = $1;

-- name: AddTaskAssignee :exec
INSERT INTO task_assignees (task_id, user_id)
VALUES ($1, $2)
ON CONFLICT DO NOTHING;

-- name: ListTaskSubtasks :many
SELECT * FROM task_subtasks
WHERE task_id = $1
ORDER BY position ASC, created_at ASC;

-- name: CreateSubtask :one
INSERT INTO task_subtasks (task_id, title, position)
VALUES (
  $1,
  $2,
  (SELECT COALESCE(MAX(position), -1) + 1 FROM task_subtasks WHERE task_id = $1)
)
RETURNING *;

-- name: GetSubtaskByID :one
SELECT * FROM task_subtasks WHERE id = $1;

-- name: ToggleSubtask :one
UPDATE task_subtasks
SET is_completed = NOT is_completed
WHERE id = $1
RETURNING *;

-- name: DeleteSubtask :exec
DELETE FROM task_subtasks WHERE id = $1;

-- name: ListTaskComments :many
SELECT c.id, c.task_id, c.body, c.created_at,
       u.id AS user_id, u.full_name, u.username, u.avatar_color
FROM task_comments c
JOIN users u ON u.id = c.user_id
WHERE c.task_id = $1
ORDER BY c.created_at ASC;

-- name: CreateTaskComment :one
INSERT INTO task_comments (task_id, user_id, body)
VALUES ($1, $2, $3)
RETURNING *;

-- name: GetWeeklyCompletedTasks :many
SELECT to_char(days.day, 'YYYY-MM-DD') AS day,
       count(t.id) AS completed_count
FROM generate_series(
  (CURRENT_DATE - INTERVAL '6 days')::date,
  CURRENT_DATE::date,
  INTERVAL '1 day'
) AS days(day)
LEFT JOIN (
  SELECT t.id, t.completed_at
  FROM tasks t
  JOIN projects p ON p.id = t.project_id
  JOIN workspace_members wm ON wm.workspace_id = p.workspace_id
  WHERE wm.user_id = $1
    AND wm.status = 'accepted'
    AND t.completed_at IS NOT NULL
) t ON t.completed_at::date = days.day::date
GROUP BY days.day
ORDER BY days.day ASC;
