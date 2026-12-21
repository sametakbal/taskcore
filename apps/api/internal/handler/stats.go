package handler

import (
	"net/http"

	"github.com/google/uuid"
)

type projectProgressDTO struct {
	ID              uuid.UUID `json:"id"`
	WorkspaceID     uuid.UUID `json:"workspaceId"`
	WorkspaceName   string    `json:"workspaceName"`
	WorkspaceColor  string    `json:"workspaceColor"`
	Title           string    `json:"title"`
	Description     string    `json:"description"`
	GoalDate        *string   `json:"goalDate"`
	TotalTasks      int64     `json:"totalTasks"`
	CompletedTasks  int64     `json:"completedTasks"`
	InProgressTasks int64     `json:"inProgressTasks"`
	ReviewTasks     int64     `json:"reviewTasks"`
	TodoTasks       int64     `json:"todoTasks"`
	Percentage      int       `json:"percentage"`
}

type dailyStatDTO struct {
	Day   string `json:"day"`
	Count int64  `json:"count"`
}

type statsResponse struct {
	Projects []projectProgressDTO `json:"projects"`
	Weekly   []dailyStatDTO       `json:"weekly"`
	Summary  struct {
		TotalProjects  int   `json:"totalProjects"`
		TotalTasks     int64 `json:"totalTasks"`
		CompletedTasks int64 `json:"completedTasks"`
		InProgress     int64 `json:"inProgress"`
	} `json:"summary"`
}

func (h *Handler) GetStats(w http.ResponseWriter, r *http.Request) {
	user := mustUser(r)

	projectRows, err := h.Store.Queries.ListUserProjectProgress(r.Context(), user.ID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not load project stats")
		return
	}

	weeklyRows, err := h.Store.Queries.GetWeeklyCompletedTasks(r.Context(), user.ID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not load weekly stats")
		return
	}

	var resp statsResponse
	resp.Projects = make([]projectProgressDTO, 0, len(projectRows))
	resp.Weekly = make([]dailyStatDTO, 0, len(weeklyRows))

	for _, p := range projectRows {
		pct := 0
		if p.TotalTasks > 0 {
			pct = int((p.CompletedTasks * 100) / p.TotalTasks)
		}
		resp.Projects = append(resp.Projects, projectProgressDTO{
			ID:              p.ID,
			WorkspaceID:     p.WorkspaceID,
			WorkspaceName:   p.WorkspaceName,
			WorkspaceColor:  p.WorkspaceColor,
			Title:           p.Title,
			Description:     p.Description,
			GoalDate:        formatDate(p.GoalDate),
			TotalTasks:      p.TotalTasks,
			CompletedTasks:  p.CompletedTasks,
			InProgressTasks: p.InProgressTasks,
			ReviewTasks:     p.ReviewTasks,
			TodoTasks:       p.TodoTasks,
			Percentage:      pct,
		})
		resp.Summary.TotalTasks += p.TotalTasks
		resp.Summary.CompletedTasks += p.CompletedTasks
		resp.Summary.InProgress += p.InProgressTasks
	}
	resp.Summary.TotalProjects = len(resp.Projects)

	for _, wRow := range weeklyRows {
		resp.Weekly = append(resp.Weekly, dailyStatDTO{
			Day:   wRow.Day,
			Count: wRow.CompletedCount,
		})
	}

	writeJSON(w, http.StatusOK, resp)
}
