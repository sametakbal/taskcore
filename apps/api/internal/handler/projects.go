package handler

import (
	"net/http"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/sametakbal/taskcore/api/internal/db/sqlc"
)

type projectDTO struct {
	ID                 uuid.UUID  `json:"id"`
	WorkspaceID        uuid.UUID  `json:"workspaceId"`
	Title              string     `json:"title"`
	Description        string     `json:"description"`
	GoalDate           *string    `json:"goalDate"`
	GithubOwner        string     `json:"githubOwner"`
	GithubRepo         string     `json:"githubRepo"`
	GithubProjectID    string     `json:"githubProjectId"`
	GithubProjectTitle string     `json:"githubProjectTitle"`
	GithubLastSyncedAt *time.Time `json:"githubLastSyncedAt"`
	JiraProjectKey     string     `json:"jiraProjectKey"`
	JiraProjectName    string     `json:"jiraProjectName"`
	JiraLastSyncedAt   *time.Time `json:"jiraLastSyncedAt"`
	TotalTasks         int64      `json:"totalTasks"`
	CompletedTasks     int64      `json:"completedTasks"`
	CreatedBy          uuid.UUID  `json:"createdBy"`
	CreatedAt          time.Time  `json:"createdAt"`
	UpdatedAt          time.Time  `json:"updatedAt"`
}

func (h *Handler) ListWorkspaceProjects(w http.ResponseWriter, r *http.Request) {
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

	rows, err := h.Store.Queries.ListWorkspaceProjects(r.Context(), wsID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not list projects")
		return
	}

	out := make([]projectDTO, 0, len(rows))
	for _, row := range rows {
		out = append(out, projectDTO{
			ID:                 row.ID,
			WorkspaceID:        row.WorkspaceID,
			Title:              row.Title,
			Description:        row.Description,
			GoalDate:           formatDate(row.GoalDate),
			GithubOwner:        row.GithubOwner,
			GithubRepo:         row.GithubRepo,
			GithubProjectID:    row.GithubProjectID,
			GithubProjectTitle: row.GithubProjectTitle,
			GithubLastSyncedAt: row.GithubLastSyncedAt,
			JiraProjectKey:     row.JiraProjectKey,
			JiraProjectName:    row.JiraProjectName,
			JiraLastSyncedAt:   row.JiraLastSyncedAt,
			TotalTasks:         row.TotalTasks,
			CompletedTasks:     row.CompletedTasks,
			CreatedBy:          row.CreatedBy,
			CreatedAt:          row.CreatedAt,
			UpdatedAt:          row.UpdatedAt,
		})
	}
	writeJSON(w, http.StatusOK, out)
}

type projectRequest struct {
	Title       string  `json:"title"`
	Description string  `json:"description"`
	GoalDate    *string `json:"goalDate"`
}

func (h *Handler) CreateProject(w http.ResponseWriter, r *http.Request) {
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

	var req projectRequest
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}
	req.Title = strings.TrimSpace(req.Title)
	if req.Title == "" {
		writeError(w, http.StatusBadRequest, "project title is required")
		return
	}
	goalDate, err := parseDate(req.GoalDate)
	if err != nil {
		writeError(w, http.StatusBadRequest, "goalDate must be YYYY-MM-DD")
		return
	}

	p, err := h.Store.Queries.CreateProject(r.Context(), sqlc.CreateProjectParams{
		WorkspaceID: wsID,
		Title:       req.Title,
		Description: strings.TrimSpace(req.Description),
		GoalDate:    goalDate,
		CreatedBy:   user.ID,
	})
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not create project")
		return
	}

	_ = h.Store.Queries.CreateActivityLog(r.Context(), sqlc.CreateActivityLogParams{
		WorkspaceID: wsID,
		ProjectID:   uuid.NullUUID{UUID: p.ID, Valid: true},
		ActorID:     user.ID,
		Action:      "created_project",
		EntityTitle: p.Title,
	})

	writeJSON(w, http.StatusCreated, projectDTO{
		ID:          p.ID,
		WorkspaceID: p.WorkspaceID,
		Title:       p.Title,
		Description: p.Description,
		GoalDate:    formatDate(p.GoalDate),
		CreatedBy:   p.CreatedBy,
		CreatedAt:   p.CreatedAt,
		UpdatedAt:   p.UpdatedAt,
	})
}

func (h *Handler) UpdateProject(w http.ResponseWriter, r *http.Request) {
	user := mustUser(r)
	projectID, err := parseUUIDParam(r, "projectId")
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid project id")
		return
	}
	existing, err := h.Store.Queries.GetProjectByID(r.Context(), projectID)
	if err != nil {
		if isNotFound(err) {
			writeError(w, http.StatusNotFound, "project not found")
			return
		}
		writeError(w, http.StatusInternalServerError, "could not load project")
		return
	}
	if _, err := h.requireWorkspaceMember(r.Context(), existing.WorkspaceID, user.ID); err != nil {
		writeError(w, http.StatusForbidden, "access denied")
		return
	}

	var req projectRequest
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}
	req.Title = strings.TrimSpace(req.Title)
	if req.Title == "" {
		writeError(w, http.StatusBadRequest, "project title is required")
		return
	}
	goalDate, err := parseDate(req.GoalDate)
	if err != nil {
		writeError(w, http.StatusBadRequest, "goalDate must be YYYY-MM-DD")
		return
	}

	p, err := h.Store.Queries.UpdateProject(r.Context(), sqlc.UpdateProjectParams{
		ID:          projectID,
		Title:       req.Title,
		Description: strings.TrimSpace(req.Description),
		GoalDate:    goalDate,
	})
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not update project")
		return
	}

	writeJSON(w, http.StatusOK, projectDTO{
		ID:          p.ID,
		WorkspaceID: p.WorkspaceID,
		Title:       p.Title,
		Description: p.Description,
		GoalDate:    formatDate(p.GoalDate),
		CreatedBy:   p.CreatedBy,
		CreatedAt:   p.CreatedAt,
		UpdatedAt:   p.UpdatedAt,
	})
}

func (h *Handler) DeleteProject(w http.ResponseWriter, r *http.Request) {
	user := mustUser(r)
	projectID, err := parseUUIDParam(r, "projectId")
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid project id")
		return
	}
	existing, err := h.Store.Queries.GetProjectByID(r.Context(), projectID)
	if err != nil {
		if isNotFound(err) {
			writeError(w, http.StatusNotFound, "project not found")
			return
		}
		writeError(w, http.StatusInternalServerError, "could not load project")
		return
	}
	if _, err := h.requireWorkspaceMember(r.Context(), existing.WorkspaceID, user.ID); err != nil {
		writeError(w, http.StatusForbidden, "access denied")
		return
	}

	if err := h.Store.Queries.DeleteProject(r.Context(), projectID); err != nil {
		writeError(w, http.StatusInternalServerError, "could not delete project")
		return
	}
	writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
}
