package handler

import (
	"net/http"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/sametakbal/taskcore/api/internal/db/sqlc"
)

type assigneeDTO struct {
	ID          uuid.UUID `json:"id"`
	FullName    string    `json:"fullName"`
	Username    string    `json:"username"`
	AvatarColor string    `json:"avatarColor"`
}

type subtaskDTO struct {
	ID          uuid.UUID `json:"id"`
	TaskID      uuid.UUID `json:"taskId"`
	Title       string    `json:"title"`
	IsCompleted bool      `json:"isCompleted"`
	Position    int32     `json:"position"`
}

type commentDTO struct {
	ID          uuid.UUID `json:"id"`
	TaskID      uuid.UUID `json:"taskId"`
	Body        string    `json:"body"`
	UserID      uuid.UUID `json:"userId"`
	FullName    string    `json:"fullName"`
	Username    string    `json:"username"`
	AvatarColor string    `json:"avatarColor"`
	CreatedAt   time.Time `json:"createdAt"`
}

type taskDTO struct {
	ID                uuid.UUID     `json:"id"`
	ProjectID         uuid.UUID     `json:"projectId"`
	Title             string        `json:"title"`
	Description       string        `json:"description"`
	Status            string        `json:"status"`
	Position          int32         `json:"position"`
	DueDate           *string       `json:"dueDate"`
	StartedAt         *time.Time    `json:"startedAt"`
	CompletedAt       *time.Time    `json:"completedAt"`
	GithubIssueNumber *int32        `json:"githubIssueNumber"`
	GithubIssueURL    string        `json:"githubIssueUrl"`
	JiraIssueKey      *string       `json:"jiraIssueKey"`
	JiraIssueURL      string        `json:"jiraIssueUrl"`
	SubtaskTotal      int64         `json:"subtaskTotal"`
	SubtaskCompleted  int64         `json:"subtaskCompleted"`
	CommentCount      int64         `json:"commentCount"`
	Assignees         []assigneeDTO `json:"assignees"`
	CreatedAt         time.Time     `json:"createdAt"`
	UpdatedAt         time.Time     `json:"updatedAt"`
}

type taskDetailDTO struct {
	taskDTO
	Subtasks []subtaskDTO `json:"subtasks"`
	Comments []commentDTO `json:"comments"`
}

func (h *Handler) ListProjectTasks(w http.ResponseWriter, r *http.Request) {
	user := mustUser(r)
	projectID, err := parseUUIDParam(r, "projectId")
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid project id")
		return
	}
	project, err := h.Store.Queries.GetProjectByID(r.Context(), projectID)
	if err != nil {
		if isNotFound(err) {
			writeError(w, http.StatusNotFound, "project not found")
			return
		}
		writeError(w, http.StatusInternalServerError, "could not load project")
		return
	}
	if _, err := h.requireWorkspaceMember(r.Context(), project.WorkspaceID, user.ID); err != nil {
		writeError(w, http.StatusForbidden, "access denied")
		return
	}

	tasks, err := h.Store.Queries.ListProjectTasks(r.Context(), projectID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not list tasks")
		return
	}
	assigneeRows, err := h.Store.Queries.ListProjectTaskAssignees(r.Context(), projectID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not list assignees")
		return
	}

	assigneeMap := make(map[uuid.UUID][]assigneeDTO)
	for _, a := range assigneeRows {
		assigneeMap[a.TaskID] = append(assigneeMap[a.TaskID], assigneeDTO{
			ID:          a.ID,
			FullName:    a.FullName,
			Username:    a.Username,
			AvatarColor: a.AvatarColor,
		})
	}

	out := make([]taskDTO, 0, len(tasks))
	for _, t := range tasks {
		assignees := assigneeMap[t.ID]
		if assignees == nil {
			assignees = []assigneeDTO{}
		}
		out = append(out, taskDTO{
			ID:                t.ID,
			ProjectID:         t.ProjectID,
			Title:             t.Title,
			Description:       t.Description,
			Status:            t.Status,
			Position:          t.Position,
			DueDate:           formatDate(t.DueDate),
			StartedAt:         t.StartedAt,
			CompletedAt:       t.CompletedAt,
			GithubIssueNumber: int4Ptr(t.GithubIssueNumber),
			GithubIssueURL:    t.GithubIssueUrl,
			JiraIssueKey:      textPtr(t.JiraIssueKey),
			JiraIssueURL:      t.JiraIssueUrl,
			SubtaskTotal:      t.SubtaskTotal,
			SubtaskCompleted:  t.SubtaskCompleted,
			CommentCount:      t.CommentCount,
			Assignees:         assignees,
			CreatedAt:         t.CreatedAt,
			UpdatedAt:         t.UpdatedAt,
		})
	}
	writeJSON(w, http.StatusOK, out)
}

type myTaskDTO struct {
	ID               uuid.UUID `json:"id"`
	ProjectID        uuid.UUID `json:"projectId"`
	ProjectTitle     string    `json:"projectTitle"`
	WorkspaceID      uuid.UUID `json:"workspaceId"`
	WorkspaceName    string    `json:"workspaceName"`
	Title            string    `json:"title"`
	Description      string    `json:"description"`
	Status           string    `json:"status"`
	DueDate          *string   `json:"dueDate"`
	SubtaskTotal     int64     `json:"subtaskTotal"`
	SubtaskCompleted int64     `json:"subtaskCompleted"`
}

func (h *Handler) ListMyTasks(w http.ResponseWriter, r *http.Request) {
	user := mustUser(r)
	rows, err := h.Store.Queries.ListMyTasks(r.Context(), user.ID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not load tasks")
		return
	}
	out := make([]myTaskDTO, 0, len(rows))
	for _, row := range rows {
		out = append(out, myTaskDTO{
			ID:               row.ID,
			ProjectID:        row.ProjectID,
			ProjectTitle:     row.ProjectTitle,
			WorkspaceID:      row.WorkspaceID,
			WorkspaceName:    row.WorkspaceName,
			Title:            row.Title,
			Description:      row.Description,
			Status:           row.Status,
			DueDate:          formatDate(row.DueDate),
			SubtaskTotal:     row.SubtaskTotal,
			SubtaskCompleted: row.SubtaskCompleted,
		})
	}
	writeJSON(w, http.StatusOK, out)
}

type createTaskRequest struct {
	Title             string      `json:"title"`
	Description       string      `json:"description"`
	Status            string      `json:"status"`
	DueDate           *string     `json:"dueDate"`
	AssigneeIDs       []uuid.UUID `json:"assigneeIds"`
	Subtasks          []string    `json:"subtasks"`
	CreateGitHubIssue bool        `json:"createGitHubIssue"`
}

func (h *Handler) CreateTask(w http.ResponseWriter, r *http.Request) {
	user := mustUser(r)
	projectID, err := parseUUIDParam(r, "projectId")
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid project id")
		return
	}
	project, err := h.Store.Queries.GetProjectByID(r.Context(), projectID)
	if err != nil {
		if isNotFound(err) {
			writeError(w, http.StatusNotFound, "project not found")
			return
		}
		writeError(w, http.StatusInternalServerError, "could not load project")
		return
	}
	if _, err := h.requireWorkspaceMember(r.Context(), project.WorkspaceID, user.ID); err != nil {
		writeError(w, http.StatusForbidden, "access denied")
		return
	}

	var req createTaskRequest
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}
	req.Title = strings.TrimSpace(req.Title)
	if req.Title == "" {
		writeError(w, http.StatusBadRequest, "task title is required")
		return
	}
	if req.Status == "" {
		req.Status = "todo"
	}
	if !isValidTaskStatus(req.Status) {
		writeError(w, http.StatusBadRequest, "invalid task status")
		return
	}
	dueDate, err := parseDate(req.DueDate)
	if err != nil {
		writeError(w, http.StatusBadRequest, "dueDate must be YYYY-MM-DD")
		return
	}

	nextPos, err := h.Store.Queries.GetNextTaskPosition(r.Context(), sqlc.GetNextTaskPositionParams{
		ProjectID: projectID,
		Status:    req.Status,
	})
	if err != nil {
		nextPos = 0
	}

	startedAt, completedAt := statusTimestamps(req.Status, nil)
	created, err := h.Store.Queries.CreateTask(r.Context(), sqlc.CreateTaskParams{
		ProjectID:   projectID,
		Title:       req.Title,
		Description: strings.TrimSpace(req.Description),
		Status:      req.Status,
		Position:    nextPos,
		DueDate:     dueDate,
		StartedAt:   startedAt,
		CompletedAt: completedAt,
		CreatedBy:   user.ID,
	})
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not create task")
		return
	}

	// Assign selected workspace members (default to creator if none given)
	assigneeIDs := req.AssigneeIDs
	if len(assigneeIDs) == 0 {
		assigneeIDs = []uuid.UUID{user.ID}
	}
	for _, aid := range assigneeIDs {
		if _, err := h.requireWorkspaceMember(r.Context(), project.WorkspaceID, aid); err == nil {
			_ = h.Store.Queries.AddTaskAssignee(r.Context(), sqlc.AddTaskAssigneeParams{
				TaskID: created.ID,
				UserID: aid,
			})
		}
	}

	for _, st := range req.Subtasks {
		st = strings.TrimSpace(st)
		if st != "" {
			_, _ = h.Store.Queries.CreateSubtask(r.Context(), sqlc.CreateSubtaskParams{
				TaskID: created.ID,
				Title:  st,
			})
		}
	}

	// Optionally create a linked GitHub issue in the project's repository
	if req.CreateGitHubIssue && project.GithubOwner != "" && project.GithubRepo != "" {
		if ghClient, err := h.getGitHubClient(r.Context(), project.WorkspaceID); err == nil {
			if issue, err := ghClient.CreateIssue(r.Context(), project.GithubOwner, project.GithubRepo, created.Title, created.Description); err == nil {
				num := pgtype.Int4{Int32: int32(issue.Number), Valid: true}
				_ = h.Store.Queries.SetTaskGitHubLink(r.Context(), sqlc.SetTaskGitHubLinkParams{
					ID:                created.ID,
					GithubIssueNumber: num,
					GithubIssueUrl:    issue.HTMLURL,
					GithubNodeID:      issue.NodeID,
				})
				created.GithubIssueNumber = num
				created.GithubIssueUrl = issue.HTMLURL
				created.GithubNodeID = issue.NodeID
			}
		}
	}

	_ = h.Store.Queries.CreateActivityLog(r.Context(), sqlc.CreateActivityLogParams{
		WorkspaceID: project.WorkspaceID,
		ProjectID:   uuid.NullUUID{UUID: projectID, Valid: true},
		ActorID:     user.ID,
		Action:      "created_task",
		EntityTitle: created.Title,
	})

	h.respondTaskDetail(w, r, created, http.StatusCreated)
}

func (h *Handler) GetTaskDetail(w http.ResponseWriter, r *http.Request) {
	user := mustUser(r)
	taskID, err := parseUUIDParam(r, "taskId")
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid task id")
		return
	}
	task, err := h.Store.Queries.GetTaskByID(r.Context(), taskID)
	if err != nil {
		if isNotFound(err) {
			writeError(w, http.StatusNotFound, "task not found")
			return
		}
		writeError(w, http.StatusInternalServerError, "could not load task")
		return
	}
	project, err := h.Store.Queries.GetProjectByID(r.Context(), task.ProjectID)
	if err != nil {
		writeError(w, http.StatusNotFound, "project not found")
		return
	}
	if _, err := h.requireWorkspaceMember(r.Context(), project.WorkspaceID, user.ID); err != nil {
		writeError(w, http.StatusForbidden, "access denied")
		return
	}

	h.respondTaskDetail(w, r, task, http.StatusOK)
}

type updateTaskRequest struct {
	Title       string       `json:"title"`
	Description string       `json:"description"`
	Status      string       `json:"status"`
	DueDate     *string      `json:"dueDate"`
	AssigneeIDs *[]uuid.UUID `json:"assigneeIds"`
}

func (h *Handler) UpdateTask(w http.ResponseWriter, r *http.Request) {
	user := mustUser(r)
	taskID, err := parseUUIDParam(r, "taskId")
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid task id")
		return
	}
	existing, err := h.Store.Queries.GetTaskByID(r.Context(), taskID)
	if err != nil {
		if isNotFound(err) {
			writeError(w, http.StatusNotFound, "task not found")
			return
		}
		writeError(w, http.StatusInternalServerError, "could not load task")
		return
	}
	project, err := h.Store.Queries.GetProjectByID(r.Context(), existing.ProjectID)
	if err != nil {
		writeError(w, http.StatusNotFound, "project not found")
		return
	}
	if _, err := h.requireWorkspaceMember(r.Context(), project.WorkspaceID, user.ID); err != nil {
		writeError(w, http.StatusForbidden, "access denied")
		return
	}

	var req updateTaskRequest
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}
	req.Title = strings.TrimSpace(req.Title)
	if req.Title == "" {
		writeError(w, http.StatusBadRequest, "task title is required")
		return
	}
	if req.Status == "" {
		req.Status = existing.Status
	}
	if !isValidTaskStatus(req.Status) {
		writeError(w, http.StatusBadRequest, "invalid status")
		return
	}
	dueDate, err := parseDate(req.DueDate)
	if err != nil {
		writeError(w, http.StatusBadRequest, "dueDate must be YYYY-MM-DD")
		return
	}

	startedAt, completedAt := existing.StartedAt, existing.CompletedAt
	if req.Status != existing.Status {
		startedAt, completedAt = statusTimestamps(req.Status, existing.StartedAt)
	}

	updated, err := h.Store.Queries.UpdateTask(r.Context(), sqlc.UpdateTaskParams{
		ID:          taskID,
		Title:       req.Title,
		Description: strings.TrimSpace(req.Description),
		Status:      req.Status,
		DueDate:     dueDate,
		StartedAt:   startedAt,
		CompletedAt: completedAt,
	})
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not update task")
		return
	}

	if req.AssigneeIDs != nil {
		_ = h.Store.Queries.ClearTaskAssignees(r.Context(), taskID)
		for _, aid := range *req.AssigneeIDs {
			if _, err := h.requireWorkspaceMember(r.Context(), project.WorkspaceID, aid); err == nil {
				_ = h.Store.Queries.AddTaskAssignee(r.Context(), sqlc.AddTaskAssigneeParams{
					TaskID: taskID,
					UserID: aid,
				})
			}
		}
	}

	if req.Status != existing.Status {
		h.pushTaskStatusToGitHub(r.Context(), project, updated, req.Status)
	}

	h.respondTaskDetail(w, r, updated, http.StatusOK)
}

type moveTaskRequest struct {
	Status   string `json:"status"`
	Position int32  `json:"position"`
}

func (h *Handler) MoveTask(w http.ResponseWriter, r *http.Request) {
	user := mustUser(r)
	taskID, err := parseUUIDParam(r, "taskId")
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid task id")
		return
	}
	existing, err := h.Store.Queries.GetTaskByID(r.Context(), taskID)
	if err != nil {
		if isNotFound(err) {
			writeError(w, http.StatusNotFound, "task not found")
			return
		}
		writeError(w, http.StatusInternalServerError, "could not load task")
		return
	}
	project, err := h.Store.Queries.GetProjectByID(r.Context(), existing.ProjectID)
	if err != nil {
		writeError(w, http.StatusNotFound, "project not found")
		return
	}
	if _, err := h.requireWorkspaceMember(r.Context(), project.WorkspaceID, user.ID); err != nil {
		writeError(w, http.StatusForbidden, "access denied")
		return
	}

	var req moveTaskRequest
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}
	if !isValidTaskStatus(req.Status) {
		writeError(w, http.StatusBadRequest, "invalid status")
		return
	}

	startedAt, completedAt := existing.StartedAt, existing.CompletedAt
	if req.Status != existing.Status {
		startedAt, completedAt = statusTimestamps(req.Status, existing.StartedAt)
	}

	updated, err := h.Store.Queries.UpdateTaskMove(r.Context(), sqlc.UpdateTaskMoveParams{
		ID:          taskID,
		Status:      req.Status,
		Position:    req.Position,
		StartedAt:   startedAt,
		CompletedAt: completedAt,
	})
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not move task")
		return
	}

	if req.Status != existing.Status {
		h.pushTaskStatusToGitHub(r.Context(), project, updated, req.Status)
		action := "moved_task_" + req.Status
		_ = h.Store.Queries.CreateActivityLog(r.Context(), sqlc.CreateActivityLogParams{
			WorkspaceID: project.WorkspaceID,
			ProjectID:   uuid.NullUUID{UUID: project.ID, Valid: true},
			ActorID:     user.ID,
			Action:      action,
			EntityTitle: updated.Title,
		})
	}

	h.respondTaskDetail(w, r, updated, http.StatusOK)
}

func (h *Handler) DeleteTask(w http.ResponseWriter, r *http.Request) {
	user := mustUser(r)
	taskID, err := parseUUIDParam(r, "taskId")
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid task id")
		return
	}
	existing, err := h.Store.Queries.GetTaskByID(r.Context(), taskID)
	if err != nil {
		if isNotFound(err) {
			writeError(w, http.StatusNotFound, "task not found")
			return
		}
		writeError(w, http.StatusInternalServerError, "could not load task")
		return
	}
	project, err := h.Store.Queries.GetProjectByID(r.Context(), existing.ProjectID)
	if err != nil {
		writeError(w, http.StatusNotFound, "project not found")
		return
	}
	if _, err := h.requireWorkspaceMember(r.Context(), project.WorkspaceID, user.ID); err != nil {
		writeError(w, http.StatusForbidden, "access denied")
		return
	}

	if err := h.Store.Queries.DeleteTask(r.Context(), taskID); err != nil {
		writeError(w, http.StatusInternalServerError, "could not delete task")
		return
	}
	writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
}

type createSubtaskRequest struct {
	Title string `json:"title"`
}

func (h *Handler) CreateSubtask(w http.ResponseWriter, r *http.Request) {
	user := mustUser(r)
	taskID, err := parseUUIDParam(r, "taskId")
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid task id")
		return
	}
	task, err := h.Store.Queries.GetTaskByID(r.Context(), taskID)
	if err != nil {
		writeError(w, http.StatusNotFound, "task not found")
		return
	}
	project, err := h.Store.Queries.GetProjectByID(r.Context(), task.ProjectID)
	if err != nil {
		writeError(w, http.StatusNotFound, "project not found")
		return
	}
	if _, err := h.requireWorkspaceMember(r.Context(), project.WorkspaceID, user.ID); err != nil {
		writeError(w, http.StatusForbidden, "access denied")
		return
	}

	var req createSubtaskRequest
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}
	req.Title = strings.TrimSpace(req.Title)
	if req.Title == "" {
		writeError(w, http.StatusBadRequest, "subtask title is required")
		return
	}

	sub, err := h.Store.Queries.CreateSubtask(r.Context(), sqlc.CreateSubtaskParams{
		TaskID: taskID,
		Title:  req.Title,
	})
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not create subtask")
		return
	}

	writeJSON(w, http.StatusCreated, subtaskDTO{
		ID:          sub.ID,
		TaskID:      sub.TaskID,
		Title:       sub.Title,
		IsCompleted: sub.IsCompleted,
		Position:    sub.Position,
	})
}

func (h *Handler) ToggleSubtask(w http.ResponseWriter, r *http.Request) {
	user := mustUser(r)
	subID, err := parseUUIDParam(r, "subtaskId")
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid subtask id")
		return
	}
	sub, err := h.Store.Queries.GetSubtaskByID(r.Context(), subID)
	if err != nil {
		writeError(w, http.StatusNotFound, "subtask not found")
		return
	}
	task, err := h.Store.Queries.GetTaskByID(r.Context(), sub.TaskID)
	if err != nil {
		writeError(w, http.StatusNotFound, "task not found")
		return
	}
	project, err := h.Store.Queries.GetProjectByID(r.Context(), task.ProjectID)
	if err != nil {
		writeError(w, http.StatusNotFound, "project not found")
		return
	}
	if _, err := h.requireWorkspaceMember(r.Context(), project.WorkspaceID, user.ID); err != nil {
		writeError(w, http.StatusForbidden, "access denied")
		return
	}

	updated, err := h.Store.Queries.ToggleSubtask(r.Context(), subID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not toggle subtask")
		return
	}

	writeJSON(w, http.StatusOK, subtaskDTO{
		ID:          updated.ID,
		TaskID:      updated.TaskID,
		Title:       updated.Title,
		IsCompleted: updated.IsCompleted,
		Position:    updated.Position,
	})
}

func (h *Handler) DeleteSubtask(w http.ResponseWriter, r *http.Request) {
	user := mustUser(r)
	subID, err := parseUUIDParam(r, "subtaskId")
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid subtask id")
		return
	}
	sub, err := h.Store.Queries.GetSubtaskByID(r.Context(), subID)
	if err != nil {
		writeError(w, http.StatusNotFound, "subtask not found")
		return
	}
	task, err := h.Store.Queries.GetTaskByID(r.Context(), sub.TaskID)
	if err != nil {
		writeError(w, http.StatusNotFound, "task not found")
		return
	}
	project, err := h.Store.Queries.GetProjectByID(r.Context(), task.ProjectID)
	if err != nil {
		writeError(w, http.StatusNotFound, "project not found")
		return
	}
	if _, err := h.requireWorkspaceMember(r.Context(), project.WorkspaceID, user.ID); err != nil {
		writeError(w, http.StatusForbidden, "access denied")
		return
	}

	if err := h.Store.Queries.DeleteSubtask(r.Context(), subID); err != nil {
		writeError(w, http.StatusInternalServerError, "could not delete subtask")
		return
	}
	writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
}

type createCommentRequest struct {
	Body string `json:"body"`
}

func (h *Handler) CreateTaskComment(w http.ResponseWriter, r *http.Request) {
	user := mustUser(r)
	taskID, err := parseUUIDParam(r, "taskId")
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid task id")
		return
	}
	task, err := h.Store.Queries.GetTaskByID(r.Context(), taskID)
	if err != nil {
		writeError(w, http.StatusNotFound, "task not found")
		return
	}
	project, err := h.Store.Queries.GetProjectByID(r.Context(), task.ProjectID)
	if err != nil {
		writeError(w, http.StatusNotFound, "project not found")
		return
	}
	if _, err := h.requireWorkspaceMember(r.Context(), project.WorkspaceID, user.ID); err != nil {
		writeError(w, http.StatusForbidden, "access denied")
		return
	}

	var req createCommentRequest
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}
	req.Body = strings.TrimSpace(req.Body)
	if req.Body == "" {
		writeError(w, http.StatusBadRequest, "comment cannot be empty")
		return
	}

	c, err := h.Store.Queries.CreateTaskComment(r.Context(), sqlc.CreateTaskCommentParams{
		TaskID: taskID,
		UserID: user.ID,
		Body:   req.Body,
	})
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not create comment")
		return
	}

	writeJSON(w, http.StatusCreated, commentDTO{
		ID:          c.ID,
		TaskID:      c.TaskID,
		Body:        c.Body,
		UserID:      user.ID,
		FullName:    user.FullName,
		Username:    user.Username,
		AvatarColor: user.AvatarColor,
		CreatedAt:   c.CreatedAt,
	})
}

func (h *Handler) respondTaskDetail(w http.ResponseWriter, r *http.Request, task sqlc.Task, statusCode int) {
	subtasks, _ := h.Store.Queries.ListTaskSubtasks(r.Context(), task.ID)
	assignees, _ := h.Store.Queries.ListTaskAssignees(r.Context(), task.ID)
	comments, _ := h.Store.Queries.ListTaskComments(r.Context(), task.ID)

	subDTOs := make([]subtaskDTO, 0, len(subtasks))
	var completedCount int64
	for _, s := range subtasks {
		if s.IsCompleted {
			completedCount++
		}
		subDTOs = append(subDTOs, subtaskDTO{
			ID:          s.ID,
			TaskID:      s.TaskID,
			Title:       s.Title,
			IsCompleted: s.IsCompleted,
			Position:    s.Position,
		})
	}

	assigneeDTOs := make([]assigneeDTO, 0, len(assignees))
	for _, a := range assignees {
		assigneeDTOs = append(assigneeDTOs, assigneeDTO{
			ID:          a.ID,
			FullName:    a.FullName,
			Username:    a.Username,
			AvatarColor: a.AvatarColor,
		})
	}

	commentDTOs := make([]commentDTO, 0, len(comments))
	for _, c := range comments {
		commentDTOs = append(commentDTOs, commentDTO{
			ID:          c.ID,
			TaskID:      c.TaskID,
			Body:        c.Body,
			UserID:      c.UserID,
			FullName:    c.FullName,
			Username:    c.Username,
			AvatarColor: c.AvatarColor,
			CreatedAt:   c.CreatedAt,
		})
	}

	writeJSON(w, statusCode, taskDetailDTO{
		taskDTO: taskDTO{
			ID:                task.ID,
			ProjectID:         task.ProjectID,
			Title:             task.Title,
			Description:       task.Description,
			Status:            task.Status,
			Position:          task.Position,
			DueDate:           formatDate(task.DueDate),
			StartedAt:         task.StartedAt,
			CompletedAt:       task.CompletedAt,
			GithubIssueNumber: int4Ptr(task.GithubIssueNumber),
			GithubIssueURL:    task.GithubIssueUrl,
			JiraIssueKey:      textPtr(task.JiraIssueKey),
			JiraIssueURL:      task.JiraIssueUrl,
			SubtaskTotal:      int64(len(subDTOs)),
			SubtaskCompleted:  completedCount,
			CommentCount:      int64(len(commentDTOs)),
			Assignees:         assigneeDTOs,
			CreatedAt:         task.CreatedAt,
			UpdatedAt:         task.UpdatedAt,
		},
		Subtasks: subDTOs,
		Comments: commentDTOs,
	})
}
