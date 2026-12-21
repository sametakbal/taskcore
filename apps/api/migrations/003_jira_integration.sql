-- Jira workspace integration (stores AES-256-GCM encrypted Jira API Token / PAT)
CREATE TABLE IF NOT EXISTS workspace_jira_integrations (
    workspace_id UUID PRIMARY KEY REFERENCES workspaces(id) ON DELETE CASCADE,
    site_url TEXT NOT NULL,
    email TEXT NOT NULL DEFAULT '',
    token_encrypted TEXT NOT NULL,
    account_name TEXT NOT NULL DEFAULT '',
    avatar_url TEXT NOT NULL DEFAULT '',
    connected_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Link a TaskCore project to a Jira project
ALTER TABLE projects
    ADD COLUMN IF NOT EXISTS jira_project_key TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS jira_project_name TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS jira_last_synced_at TIMESTAMPTZ;

-- Link individual TaskCore Kanban tasks to Jira issues
ALTER TABLE tasks
    ADD COLUMN IF NOT EXISTS jira_issue_key TEXT,
    ADD COLUMN IF NOT EXISTS jira_issue_url TEXT NOT NULL DEFAULT '';

CREATE UNIQUE INDEX IF NOT EXISTS idx_tasks_project_jira_issue
    ON tasks(project_id, jira_issue_key)
    WHERE jira_issue_key IS NOT NULL;
