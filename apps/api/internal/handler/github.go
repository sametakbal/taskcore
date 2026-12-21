package handler

import (
	"context"
	"net/http"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/sametakbal/taskcore/api/internal/crypto"
	"github.com/sametakbal/taskcore/api/internal/db/sqlc"
	gh "github.com/sametakbal/taskcore/api/internal/github"
)

type githubStatusDTO struct {
	Connected bool       `json:"connected"`
	Login     string     `json:"login,omitempty"`
	AvatarURL string     `json:"avatarUrl,omitempty"`
	UpdatedAt *time.Time `json:"updatedAt,omitempty"`
}

func (h *Handler) getGitHubClient(ctx context.Context, workspaceID uuid.UUID) (*gh.Client, error) {
	integ, err := h.Store.Queries.GetWorkspaceGitHubIntegration(ctx, workspaceID)
	if err != nil {
		return nil, err
	}
	token, err := crypto.Decrypt(integ.TokenEncrypted, h.EncryptionKey)
	if err != nil {
		return nil, err
	}
	return gh.NewClient(token), nil
}

func (h *Handler) GetWorkspaceGitHubStatus(w http.ResponseWriter, r *http.Request) {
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

	integ, err := h.Store.Queries.GetWorkspaceGitHubIntegration(r.Context(), wsID)
	if err != nil {
		if isNotFound(err) {
			writeJSON(w, http.StatusOK, githubStatusDTO{Connected: false})
			return
		}
		writeError(w, http.StatusInternalServerError, "could not load github integration")
		return
	}

	writeJSON(w, http.StatusOK, githubStatusDTO{
		Connected: true,
		Login:     integ.GithubLogin,
		AvatarURL: integ.GithubAvatarUrl,
		UpdatedAt: &integ.UpdatedAt,
	})
}

type connectGitHubRequest struct {
	Token string `json:"token"`
}

func (h *Handler) ConnectWorkspaceGitHub(w http.ResponseWriter, r *http.Request) {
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
		writeError(w, http.StatusForbidden, "only workspace owners or admins can configure GitHub")
		return
	}

	var req connectGitHubRequest
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}
	req.Token = strings.TrimSpace(req.Token)
	if req.Token == "" {
		writeError(w, http.StatusBadRequest, "GitHub Personal Access Token is required")
		return
	}

	client := gh.NewClient(req.Token)
	viewer, err := client.GetViewer(r.Context())
	if err != nil {
		writeError(w, http.StatusBadRequest, "GitHub token verification failed: "+err.Error())
		return
	}

	encrypted, err := crypto.Encrypt(req.Token, h.EncryptionKey)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not encrypt token")
		return
	}

	saved, err := h.Store.Queries.UpsertWorkspaceGitHubIntegration(r.Context(), sqlc.UpsertWorkspaceGitHubIntegrationParams{
		WorkspaceID:     wsID,
		TokenEncrypted:  encrypted,
		GithubLogin:     viewer.Login,
		GithubAvatarUrl: viewer.AvatarURL,
		ConnectedBy:     user.ID,
	})
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not save GitHub integration")
		return
	}

	_ = h.Store.Queries.CreateActivityLog(r.Context(), sqlc.CreateActivityLogParams{
		WorkspaceID: wsID,
		ActorID:     user.ID,
		Action:      "connected_github",
		EntityTitle: "@" + viewer.Login,
	})

	writeJSON(w, http.StatusOK, githubStatusDTO{
		Connected: true,
		Login:     saved.GithubLogin,
		AvatarURL: saved.GithubAvatarUrl,
		UpdatedAt: &saved.UpdatedAt,
	})
}

func (h *Handler) DisconnectWorkspaceGitHub(w http.ResponseWriter, r *http.Request) {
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
		writeError(w, http.StatusForbidden, "only workspace owners or admins can disconnect GitHub")
		return
	}

	if err := h.Store.Queries.DeleteWorkspaceGitHubIntegration(r.Context(), wsID); err != nil {
		writeError(w, http.StatusInternalServerError, "could not disconnect GitHub")
		return
	}
	writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
}

type githubRepoDTO struct {
	ID              int64  `json:"id"`
	Owner           string `json:"owner"`
	Name            string `json:"name"`
	FullName        string `json:"fullName"`
	Description     string `json:"description"`
	Private         bool   `json:"private"`
	HTMLURL         string `json:"htmlUrl"`
	OpenIssuesCount int    `json:"openIssuesCount"`
}

func (h *Handler) ListWorkspaceGitHubRepos(w http.ResponseWriter, r *http.Request) {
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

	client, err := h.getGitHubClient(r.Context(), wsID)
	if err != nil {
		writeError(w, http.StatusBadRequest, "GitHub is not connected for this workspace")
		return
	}

	repos, err := client.ListRepos(r.Context())
	if err != nil {
		writeError(w, http.StatusBadGateway, err.Error())
		return
	}

	out := make([]githubRepoDTO, 0, len(repos))
	for _, repo := range repos {
		out = append(out, githubRepoDTO{
			ID:              repo.ID,
			Owner:           repo.Owner.Login,
			Name:            repo.Name,
			FullName:        repo.FullName,
			Description:     repo.Description,
			Private:         repo.Private,
			HTMLURL:         repo.HTMLURL,
			OpenIssuesCount: repo.OpenIssuesCount,
		})
	}
	writeJSON(w, http.StatusOK, out)
}

func (h *Handler) ListWorkspaceGitHubProjects(w http.ResponseWriter, r *http.Request) {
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

	client, err := h.getGitHubClient(r.Context(), wsID)
	if err != nil {
		writeError(w, http.StatusBadRequest, "GitHub is not connected for this workspace")
		return
	}

	projects, err := client.ListProjectsV2(r.Context())
	if err != nil {
		// Fine-grained PATs without read:project scope fail GraphQL projectsV2; return empty with note header
		writeJSON(w, http.StatusOK, map[string]any{
			"projects": []gh.ProjectV2{},
			"warning":  err.Error(),
		})
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"projects": projects,
	})
}

type linkGitHubRequest struct {
	Owner        string `json:"owner"`
	Repo         string `json:"repo"`
	ProjectID    string `json:"projectId"`
	ProjectTitle string `json:"projectTitle"`
}

func (h *Handler) LinkProjectGitHub(w http.ResponseWriter, r *http.Request) {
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

	var req linkGitHubRequest
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}

	updated, err := h.Store.Queries.LinkProjectGitHub(r.Context(), sqlc.LinkProjectGitHubParams{
		ID:                 projectID,
		GithubOwner:        strings.TrimSpace(req.Owner),
		GithubRepo:         strings.TrimSpace(req.Repo),
		GithubProjectID:    strings.TrimSpace(req.ProjectID),
		GithubProjectTitle: strings.TrimSpace(req.ProjectTitle),
	})
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not link GitHub source")
		return
	}

	writeJSON(w, http.StatusOK, projectDTO{
		ID:                 updated.ID,
		WorkspaceID:        updated.WorkspaceID,
		Title:              updated.Title,
		Description:        updated.Description,
		GoalDate:           formatDate(updated.GoalDate),
		GithubOwner:        updated.GithubOwner,
		GithubRepo:         updated.GithubRepo,
		GithubProjectID:    updated.GithubProjectID,
		GithubProjectTitle: updated.GithubProjectTitle,
		GithubLastSyncedAt: updated.GithubLastSyncedAt,
		CreatedBy:          updated.CreatedBy,
		CreatedAt:          updated.CreatedAt,
		UpdatedAt:          updated.UpdatedAt,
	})
}

type syncResultDTO struct {
	Imported int `json:"imported"`
	Updated  int `json:"updated"`
	Total    int `json:"total"`
}

func (h *Handler) SyncProjectGitHub(w http.ResponseWriter, r *http.Request) {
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

	res, err := h.syncProjectFromGitHub(r.Context(), project, user.ID)
	if err != nil {
		writeError(w, http.StatusBadGateway, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, res)
}

type importGitHubProjectRequest struct {
	Title        string `json:"title"`
	Description  string `json:"description"`
	Owner        string `json:"owner"`
	Repo         string `json:"repo"`
	ProjectID    string `json:"projectId"`
	ProjectTitle string `json:"projectTitle"`
}

func (h *Handler) ImportGitHubAsProject(w http.ResponseWriter, r *http.Request) {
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

	var req importGitHubProjectRequest
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}
	title := strings.TrimSpace(req.Title)
	if title == "" {
		if req.ProjectTitle != "" {
			title = req.ProjectTitle
		} else if req.Repo != "" {
			title = req.Repo
		} else {
			writeError(w, http.StatusBadRequest, "project title or GitHub repo/project is required")
			return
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

	linked, err := h.Store.Queries.LinkProjectGitHub(r.Context(), sqlc.LinkProjectGitHubParams{
		ID:                 created.ID,
		GithubOwner:        strings.TrimSpace(req.Owner),
		GithubRepo:         strings.TrimSpace(req.Repo),
		GithubProjectID:    strings.TrimSpace(req.ProjectID),
		GithubProjectTitle: strings.TrimSpace(req.ProjectTitle),
	})
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not link GitHub source")
		return
	}

	syncRes, err := h.syncProjectFromGitHub(r.Context(), linked, user.ID)
	if err != nil {
		writeError(w, http.StatusBadGateway, "project created but GitHub sync failed: "+err.Error())
		return
	}

	writeJSON(w, http.StatusCreated, map[string]any{
		"project": projectDTO{
			ID:                 linked.ID,
			WorkspaceID:        linked.WorkspaceID,
			Title:              linked.Title,
			Description:        linked.Description,
			GoalDate:           formatDate(linked.GoalDate),
			GithubOwner:        linked.GithubOwner,
			GithubRepo:         linked.GithubRepo,
			GithubProjectID:    linked.GithubProjectID,
			GithubProjectTitle: linked.GithubProjectTitle,
			CreatedBy:          linked.CreatedBy,
			CreatedAt:          linked.CreatedAt,
			UpdatedAt:          linked.UpdatedAt,
		},
		"sync": syncRes,
	})
}

func (h *Handler) syncProjectFromGitHub(ctx context.Context, project sqlc.Project, actorID uuid.UUID) (*syncResultDTO, error) {
	if project.GithubOwner == "" && project.GithubProjectID == "" {
		return nil, errSimple("project is not linked to a GitHub repository or Project v2")
	}

	client, err := h.getGitHubClient(ctx, project.WorkspaceID)
	if err != nil {
		return nil, errSimple("GitHub is not connected for this workspace")
	}

	type incomingItem struct {
		issueNumber *int32
		title       string
		body        string
		status      string
		url         string
		nodeID      string
	}

	var incoming []incomingItem

	// 1. If a GitHub Project v2 is linked, pull items with their real GitHub board Status column
	if project.GithubProjectID != "" {
		items, err := client.ListProjectV2Items(ctx, project.GithubProjectID)
		if err != nil {
			return nil, err
		}
		for _, item := range items {
			var num *int32
			if item.Number > 0 {
				n := int32(item.Number)
				num = &n
			}
			incoming = append(incoming, incomingItem{
				issueNumber: num,
				title:       item.Title,
				body:        item.Body,
				status:      gh.MapStatus(item.StatusName, item.State, item.Labels),
				url:         item.URL,
				nodeID:      item.NodeID,
			})
		}
	} else if project.GithubOwner != "" && project.GithubRepo != "" {
		// 2. Otherwise pull issues from the linked repository
		issues, err := client.ListIssues(ctx, project.GithubOwner, project.GithubRepo)
		if err != nil {
			return nil, err
		}
		for _, issue := range issues {
			labels := make([]string, 0, len(issue.Labels))
			for _, l := range issue.Labels {
				labels = append(labels, l.Name)
			}
			n := int32(issue.Number)
			incoming = append(incoming, incomingItem{
				issueNumber: &n,
				title:       issue.Title,
				body:        issue.Body,
				status:      gh.MapStatus("", issue.State, labels),
				url:         issue.HTMLURL,
				nodeID:      issue.NodeID,
			})
		}
	}

	res := &syncResultDTO{}
	for idx, item := range incoming {
		var isExisting bool
		var issueNum pgtype.Int4
		if item.issueNumber != nil {
			issueNum = pgtype.Int4{Int32: *item.issueNumber, Valid: true}
			if _, err := h.Store.Queries.GetTaskByGitHubIssue(ctx, sqlc.GetTaskByGitHubIssueParams{
				ProjectID:         project.ID,
				GithubIssueNumber: issueNum,
			}); err == nil {
				isExisting = true
			}
		}

		desc := strings.TrimSpace(item.body)
		if len(desc) > 1000 {
			desc = desc[:997] + "..."
		}
		startedAt, completedAt := statusTimestamps(item.status, nil)

		var task sqlc.Task
		var err error
		if issueNum.Valid {
			task, err = h.Store.Queries.UpsertTaskFromGitHub(ctx, sqlc.UpsertTaskFromGitHubParams{
				ProjectID:         project.ID,
				Title:             item.title,
				Description:       desc,
				Status:            item.status,
				Position:          int32(idx),
				StartedAt:         startedAt,
				CompletedAt:       completedAt,
				CreatedBy:         actorID,
				GithubIssueNumber: issueNum,
				GithubIssueUrl:    item.url,
				GithubNodeID:      item.nodeID,
			})
		} else {
			task, err = h.Store.Queries.CreateTask(ctx, sqlc.CreateTaskParams{
				ProjectID:   project.ID,
				Title:       item.title,
				Description: desc,
				Status:      item.status,
				Position:    int32(idx),
				StartedAt:   startedAt,
				CompletedAt: completedAt,
				CreatedBy:   actorID,
			})
		}
		if err != nil {
			continue
		}

		if isExisting {
			res.Updated++
		} else {
			res.Imported++
			// Import markdown checklist subtasks on first import
			for _, sub := range gh.ExtractChecklist(item.body) {
				createdSub, err := h.Store.Queries.CreateSubtask(ctx, sqlc.CreateSubtaskParams{
					TaskID: task.ID,
					Title:  sub.Title,
				})
				if err == nil && sub.IsCompleted {
					_, _ = h.Store.Queries.ToggleSubtask(ctx, createdSub.ID)
				}
			}
		}
	}

	res.Total = res.Imported + res.Updated
	_ = h.Store.Queries.MarkProjectGitHubSynced(ctx, project.ID)
	_ = h.Store.Queries.CreateActivityLog(ctx, sqlc.CreateActivityLogParams{
		WorkspaceID: project.WorkspaceID,
		ProjectID:   uuid.NullUUID{UUID: project.ID, Valid: true},
		ActorID:     actorID,
		Action:      "synced_github",
		EntityTitle: project.Title,
	})

	return res, nil
}

// pushTaskStatusToGitHub syncs completed <-> closed/open when a task is linked to a GitHub repo issue.
func (h *Handler) pushTaskStatusToGitHub(ctx context.Context, project sqlc.Project, task sqlc.Task, newStatus string) {
	if !task.GithubIssueNumber.Valid || project.GithubOwner == "" || project.GithubRepo == "" {
		return
	}
	client, err := h.getGitHubClient(ctx, project.WorkspaceID)
	if err != nil {
		return
	}
	ghState := "open"
	if newStatus == "completed" {
		ghState = "closed"
	}
	_ = client.UpdateIssueState(ctx, project.GithubOwner, project.GithubRepo, int(task.GithubIssueNumber.Int32), ghState)
}

type simpleError string

func (e simpleError) Error() string { return string(e) }
func errSimple(s string) error      { return simpleError(s) }
