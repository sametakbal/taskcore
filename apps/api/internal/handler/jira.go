package handler

import (
	"context"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/sametakbal/taskcore/api/internal/crypto"
	"github.com/sametakbal/taskcore/api/internal/db/sqlc"
	"github.com/sametakbal/taskcore/api/internal/jira"
)

type jiraStatusDTO struct {
	Connected   bool       `json:"connected"`
	SiteURL     string     `json:"siteUrl,omitempty"`
	Email       string     `json:"email,omitempty"`
	AccountName string     `json:"accountName,omitempty"`
	AvatarURL   string     `json:"avatarUrl,omitempty"`
	UpdatedAt   *time.Time `json:"updatedAt,omitempty"`
}

func (h *Handler) getJiraClient(ctx context.Context, workspaceID uuid.UUID) (*jira.Client, error) {
	integ, err := h.Store.Queries.GetWorkspaceJiraIntegration(ctx, workspaceID)
	if err != nil {
		return nil, err
	}
	token, err := crypto.Decrypt(integ.TokenEncrypted, h.EncryptionKey)
	if err != nil {
		return nil, err
	}
	return jira.NewClient(integ.SiteUrl, integ.Email, token)
}

func (h *Handler) GetWorkspaceJiraStatus(w http.ResponseWriter, r *http.Request) {
	user := mustUser(r)
	wsID, err := parseUUIDParam(r, "workspaceId")
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid workspace id")
		return
	}
	if _, err := h.requireWorkspaceMember(r.Context(), wsID, user.ID); err != nil {
		writeError(w, http.StatusForbidden, "access denied")
		return
	}

	integ, err := h.Store.Queries.GetWorkspaceJiraIntegration(r.Context(), wsID)
	if err != nil {
		if isNotFound(err) {
			writeJSON(w, http.StatusOK, jiraStatusDTO{Connected: false})
			return
		}
		writeError(w, http.StatusInternalServerError, "could not load Jira integration")
		return
	}

	writeJSON(w, http.StatusOK, jiraStatusDTO{
		Connected:   true,
		SiteURL:     integ.SiteUrl,
		Email:       integ.Email,
		AccountName: integ.AccountName,
		AvatarURL:   integ.AvatarUrl,
		UpdatedAt:   &integ.UpdatedAt,
	})
}

type connectJiraRequest struct {
	SiteURL string `json:"siteUrl"`
	Email   string `json:"email"`
	Token   string `json:"token"`
}

func (h *Handler) ConnectWorkspaceJira(w http.ResponseWriter, r *http.Request) {
	user := mustUser(r)
	wsID, err := parseUUIDParam(r, "workspaceId")
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid workspace id")
		return
	}
	member, err := h.requireWorkspaceMember(r.Context(), wsID, user.ID)
	if err != nil {
		writeError(w, http.StatusForbidden, "access denied")
		return
	}
	if member.Role != "owner" && member.Role != "admin" {
		writeError(w, http.StatusForbidden, "only workspace owners or admins can configure Jira")
		return
	}

	var req connectJiraRequest
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}
	req.Token = strings.TrimSpace(req.Token)
	req.Email = strings.TrimSpace(req.Email)
	if req.Token == "" {
		writeError(w, http.StatusBadRequest, "Jira API token is required")
		return
	}

	client, err := jira.NewClient(req.SiteURL, req.Email, req.Token)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	me, err := client.GetMyself(r.Context())
	if err != nil {
		writeError(w, http.StatusBadRequest, "Jira authentication failed: "+err.Error())
		return
	}

	encrypted, err := crypto.Encrypt(req.Token, h.EncryptionKey)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not encrypt Jira token")
		return
	}

	avatarURL := me.AvatarURLs["48x48"]
	if avatarURL == "" {
		avatarURL = me.AvatarURLs["32x32"]
	}
	accountName := me.DisplayName
	if accountName == "" {
		accountName = req.Email
	}

	saved, err := h.Store.Queries.UpsertWorkspaceJiraIntegration(r.Context(), sqlc.UpsertWorkspaceJiraIntegrationParams{
		WorkspaceID:    wsID,
		SiteUrl:        client.SiteURL(),
		Email:          req.Email,
		TokenEncrypted: encrypted,
		AccountName:    accountName,
		AvatarUrl:      avatarURL,
		ConnectedBy:    user.ID,
	})
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not save Jira integration")
		return
	}

	_ = h.Store.Queries.CreateActivityLog(r.Context(), sqlc.CreateActivityLogParams{
		WorkspaceID: wsID,
		ActorID:     user.ID,
		Action:      "connected_jira",
		EntityTitle: saved.SiteUrl,
	})

	writeJSON(w, http.StatusOK, jiraStatusDTO{
		Connected:   true,
		SiteURL:     saved.SiteUrl,
		Email:       saved.Email,
		AccountName: saved.AccountName,
		AvatarURL:   saved.AvatarUrl,
		UpdatedAt:   &saved.UpdatedAt,
	})
}

func (h *Handler) DisconnectWorkspaceJira(w http.ResponseWriter, r *http.Request) {
	user := mustUser(r)
	wsID, err := parseUUIDParam(r, "workspaceId")
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid workspace id")
		return
	}
	member, err := h.requireWorkspaceMember(r.Context(), wsID, user.ID)
	if err != nil {
		writeError(w, http.StatusForbidden, "access denied")
		return
	}
	if member.Role != "owner" && member.Role != "admin" {
		writeError(w, http.StatusForbidden, "only workspace owners or admins can disconnect Jira")
		return
	}

	if err := h.Store.Queries.DeleteWorkspaceJiraIntegration(r.Context(), wsID); err != nil {
		writeError(w, http.StatusInternalServerError, "could not disconnect Jira")
		return
	}
	writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
}

type jiraProjectDTO struct {
	ID             string `json:"id"`
	Key            string `json:"key"`
	Name           string `json:"name"`
	ProjectTypeKey string `json:"projectTypeKey"`
	AvatarURL      string `json:"avatarUrl"`
}

func (h *Handler) ListWorkspaceJiraProjects(w http.ResponseWriter, r *http.Request) {
	user := mustUser(r)
	wsID, err := parseUUIDParam(r, "workspaceId")
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid workspace id")
		return
	}
	if _, err := h.requireWorkspaceMember(r.Context(), wsID, user.ID); err != nil {
		writeError(w, http.StatusForbidden, "access denied")
		return
	}

	client, err := h.getJiraClient(r.Context(), wsID)
	if err != nil {
		writeError(w, http.StatusBadRequest, "Jira is not connected for this workspace")
		return
	}

	projects, err := client.ListProjects(r.Context())
	if err != nil {
		writeError(w, http.StatusBadGateway, err.Error())
		return
	}

	out := make([]jiraProjectDTO, 0, len(projects))
	for _, p := range projects {
		out = append(out, jiraProjectDTO{
			ID:             p.ID,
			Key:            p.Key,
			Name:           p.Name,
			ProjectTypeKey: p.ProjectTypeKey,
			AvatarURL:      p.AvatarURLs["32x32"],
		})
	}
	writeJSON(w, http.StatusOK, out)
}

type linkJiraRequest struct {
	ProjectKey  string `json:"projectKey"`
	ProjectName string `json:"projectName"`
}

func (h *Handler) LinkProjectJira(w http.ResponseWriter, r *http.Request) {
	user := mustUser(r)
	projectID, err := parseUUIDParam(r, "projectId")
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid project id")
		return
	}
	existing, err := h.Store.Queries.GetProjectByID(r.Context(), projectID)
	if err != nil {
		writeError(w, http.StatusNotFound, "project not found")
		return
	}
	if _, err := h.requireWorkspaceMember(r.Context(), existing.WorkspaceID, user.ID); err != nil {
		writeError(w, http.StatusForbidden, "access denied")
		return
	}

	var req linkJiraRequest
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}

	updated, err := h.Store.Queries.LinkProjectJira(r.Context(), sqlc.LinkProjectJiraParams{
		ID:              projectID,
		JiraProjectKey:  strings.TrimSpace(req.ProjectKey),
		JiraProjectName: strings.TrimSpace(req.ProjectName),
	})
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not link Jira project")
		return
	}

	writeJSON(w, http.StatusOK, projectDTOFromModel(updated))
}

type syncJiraRequest struct {
	JQL string `json:"jql"`
}

func (h *Handler) SyncProjectJira(w http.ResponseWriter, r *http.Request) {
	user := mustUser(r)
	projectID, err := parseUUIDParam(r, "projectId")
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid project id")
		return
	}
	project, err := h.Store.Queries.GetProjectByID(r.Context(), projectID)
	if err != nil {
		writeError(w, http.StatusNotFound, "project not found")
		return
	}
	if _, err := h.requireWorkspaceMember(r.Context(), project.WorkspaceID, user.ID); err != nil {
		writeError(w, http.StatusForbidden, "access denied")
		return
	}

	var req syncJiraRequest
	_ = decodeJSON(r, &req) // optional body

	res, err := h.syncProjectFromJira(r.Context(), project, user.ID, strings.TrimSpace(req.JQL))
	if err != nil {
		writeError(w, http.StatusBadGateway, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, res)
}

type importJiraProjectRequest struct {
	Title       string `json:"title"`
	Description string `json:"description"`
	ProjectKey  string `json:"projectKey"`
	ProjectName string `json:"projectName"`
	JQL         string `json:"jql"`
}

func (h *Handler) ImportJiraAsProject(w http.ResponseWriter, r *http.Request) {
	user := mustUser(r)
	wsID, err := parseUUIDParam(r, "workspaceId")
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid workspace id")
		return
	}
	if _, err := h.requireWorkspaceMember(r.Context(), wsID, user.ID); err != nil {
		writeError(w, http.StatusForbidden, "access denied")
		return
	}

	var req importJiraProjectRequest
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}
	req.ProjectKey = strings.TrimSpace(req.ProjectKey)
	if req.ProjectKey == "" && strings.TrimSpace(req.JQL) == "" {
		writeError(w, http.StatusBadRequest, "Jira project key or custom JQL is required")
		return
	}

	title := strings.TrimSpace(req.Title)
	if title == "" {
		if req.ProjectName != "" {
			title = req.ProjectName
		} else if req.ProjectKey != "" {
			title = "Jira " + req.ProjectKey
		} else {
			title = "Jira Import"
		}
	}

	created, err := h.Store.Queries.CreateProject(r.Context(), sqlc.CreateProjectParams{
		WorkspaceID: wsID,
		Title:       title,
		Description: strings.TrimSpace(req.Description),
		CreatedBy:   user.ID,
	})
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not create project")
		return
	}

	linked, err := h.Store.Queries.LinkProjectJira(r.Context(), sqlc.LinkProjectJiraParams{
		ID:              created.ID,
		JiraProjectKey:  req.ProjectKey,
		JiraProjectName: strings.TrimSpace(req.ProjectName),
	})
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not link Jira project")
		return
	}

	syncRes, err := h.syncProjectFromJira(r.Context(), linked, user.ID, strings.TrimSpace(req.JQL))
	if err != nil {
		writeError(w, http.StatusBadGateway, "project created but Jira sync failed: "+err.Error())
		return
	}

	writeJSON(w, http.StatusCreated, map[string]any{
		"project": projectDTOFromModel(linked),
		"sync":    syncRes,
	})
}

func (h *Handler) syncProjectFromJira(ctx context.Context, project sqlc.Project, actorID uuid.UUID, customJQL string) (*syncResultDTO, error) {
	jql := customJQL
	if jql == "" {
		if project.JiraProjectKey == "" {
			return nil, errSimple("project is not linked to a Jira project key")
		}
		jql = fmt.Sprintf(`project = "%s" ORDER BY updated DESC`, strings.ReplaceAll(project.JiraProjectKey, `"`, ""))
	}

	client, err := h.getJiraClient(ctx, project.WorkspaceID)
	if err != nil {
		return nil, errSimple("Jira is not connected for this workspace")
	}

	issues, err := client.SearchIssues(ctx, jql)
	if err != nil {
		return nil, err
	}

	res := &syncResultDTO{}
	for idx, issue := range issues {
		keyText := pgtype.Text{String: issue.Key, Valid: issue.Key != ""}
		var isExisting bool
		if keyText.Valid {
			if _, err := h.Store.Queries.GetTaskByJiraIssue(ctx, sqlc.GetTaskByJiraIssueParams{
				ProjectID:    project.ID,
				JiraIssueKey: keyText,
			}); err == nil {
				isExisting = true
			}
		}

		status := jira.MapStatus(issue.StatusName, issue.StatusCategory)
		startedAt, completedAt := statusTimestamps(status, nil)
		dueDate, _ := parseDate(&issue.DueDate)

		desc := issue.Description
		if len(desc) > 1000 {
			desc = desc[:997] + "..."
		}

		task, err := h.Store.Queries.UpsertTaskFromJira(ctx, sqlc.UpsertTaskFromJiraParams{
			ProjectID:    project.ID,
			Title:        issue.Summary,
			Description:  desc,
			Status:       status,
			Position:     int32(idx),
			DueDate:      dueDate,
			StartedAt:    startedAt,
			CompletedAt:  completedAt,
			CreatedBy:    actorID,
			JiraIssueKey: keyText,
			JiraIssueUrl: issue.BrowseURL,
		})
		if err != nil {
			continue
		}

		if isExisting {
			res.Updated++
		} else {
			res.Imported++
			for _, sub := range issue.Subtasks {
				if sub.Title == "" {
					continue
				}
				createdSub, err := h.Store.Queries.CreateSubtask(ctx, sqlc.CreateSubtaskParams{
					TaskID: task.ID,
					Title:  sub.Title,
				})
				if err == nil && sub.IsDone {
					_, _ = h.Store.Queries.ToggleSubtask(ctx, createdSub.ID)
				}
			}
		}
	}

	res.Total = res.Imported + res.Updated
	_ = h.Store.Queries.MarkProjectJiraSynced(ctx, project.ID)
	_ = h.Store.Queries.CreateActivityLog(ctx, sqlc.CreateActivityLogParams{
		WorkspaceID: project.WorkspaceID,
		ProjectID:   uuid.NullUUID{UUID: project.ID, Valid: true},
		ActorID:     actorID,
		Action:      "synced_jira",
		EntityTitle: project.Title,
	})

	return res, nil
}

func projectDTOFromModel(p sqlc.Project) projectDTO {
	return projectDTO{
		ID:                 p.ID,
		WorkspaceID:        p.WorkspaceID,
		Title:              p.Title,
		Description:        p.Description,
		GoalDate:           formatDate(p.GoalDate),
		GithubOwner:        p.GithubOwner,
		GithubRepo:         p.GithubRepo,
		GithubProjectID:    p.GithubProjectID,
		GithubProjectTitle: p.GithubProjectTitle,
		GithubLastSyncedAt: p.GithubLastSyncedAt,
		JiraProjectKey:     p.JiraProjectKey,
		JiraProjectName:    p.JiraProjectName,
		JiraLastSyncedAt:   p.JiraLastSyncedAt,
		CreatedBy:          p.CreatedBy,
		CreatedAt:          p.CreatedAt,
		UpdatedAt:          p.UpdatedAt,
	}
}
