-- GitHub workspace integration (stores AES-256-GCM encrypted Personal Access Token)
CREATE TABLE IF NOT EXISTS workspace_github_integrations (
    workspace_id UUID PRIMARY KEY REFERENCES workspaces(id) ON DELETE CASCADE,
    token_encrypted TEXT NOT NULL,
    github_login TEXT NOT NULL DEFAULT '',
    github_avatar_url TEXT NOT NULL DEFAULT '',
    connected_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Link a TaskCore project to a GitHub repository (and optional GitHub Project v2)
ALTER TABLE projects
    ADD COLUMN IF NOT EXISTS github_owner TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS github_repo TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS github_project_id TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS github_project_title TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS github_last_synced_at TIMESTAMPTZ;

-- Link individual TaskCore Kanban tasks to GitHub issues
ALTER TABLE tasks
    ADD COLUMN IF NOT EXISTS github_issue_number INT,
    ADD COLUMN IF NOT EXISTS github_issue_url TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS github_node_id TEXT NOT NULL DEFAULT '';

CREATE UNIQUE INDEX IF NOT EXISTS idx_tasks_project_github_issue
    ON tasks(project_id, github_issue_number)
    WHERE github_issue_number IS NOT NULL;
