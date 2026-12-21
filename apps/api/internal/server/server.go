package server

import (
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/go-chi/cors"
	"github.com/sametakbal/taskcore/api/internal/auth"
	"github.com/sametakbal/taskcore/api/internal/config"
	"github.com/sametakbal/taskcore/api/internal/db"
	"github.com/sametakbal/taskcore/api/internal/handler"
)

func NewRouter(cfg config.Config, store *db.Store, logger *slog.Logger) http.Handler {
	r := chi.NewRouter()

	r.Use(middleware.RequestID)
	r.Use(middleware.RealIP)
	r.Use(middleware.Recoverer)
	r.Use(middleware.Timeout(30 * time.Second))
	r.Use(cors.Handler(cors.Options{
		AllowedOrigins:   strings.Split(cfg.CORSOrigin, ","),
		AllowedMethods:   []string{"GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"},
		AllowedHeaders:   []string{"Accept", "Authorization", "Content-Type", "X-CSRF-Token"},
		AllowCredentials: true,
		MaxAge:           300,
	}))
	r.Use(csrfOriginCheck(cfg.CORSOrigin))
	r.Use(auth.Middleware(store.Queries))

	h := &handler.Handler{
		Store:         store,
		CookieSecure:  cfg.CookieSecure,
		EncryptionKey: cfg.EncryptionKey,
	}

	r.Get("/api/health", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"status":"ok"}`))
	})

	r.Route("/api", func(api chi.Router) {
		// Public auth endpoints
		api.Post("/auth/register", h.Register)
		api.Post("/auth/login", h.Login)
		api.Post("/auth/logout", h.Logout)

		// Protected routes
		api.Group(func(p chi.Router) {
			p.Use(auth.RequireAuth)

			p.Get("/auth/me", h.Me)
			p.Patch("/account/profile", h.UpdateProfile)
			p.Post("/account/password", h.ChangePassword)
			p.Get("/users/search", h.SearchUsers)

			// Workspaces & Members
			p.Get("/workspaces", h.ListWorkspaces)
			p.Post("/workspaces", h.CreateWorkspace)
			p.Delete("/workspaces/{workspaceId}", h.DeleteWorkspace)
			p.Get("/workspaces/{workspaceId}/members", h.ListWorkspaceMembers)
			p.Post("/workspaces/{workspaceId}/members", h.InviteWorkspaceMember)
			p.Delete("/workspaces/{workspaceId}/members/{userId}", h.RemoveWorkspaceMember)
			p.Get("/workspaces/{workspaceId}/activity", h.ListWorkspaceActivity)

			// Invitations (Notifications)
			p.Get("/invitations", h.ListInvitations)
			p.Post("/invitations/{workspaceId}/accept", h.AcceptInvitation)
			p.Post("/invitations/{workspaceId}/decline", h.DeclineInvitation)

			// Projects
			p.Get("/workspaces/{workspaceId}/projects", h.ListWorkspaceProjects)
			p.Post("/workspaces/{workspaceId}/projects", h.CreateProject)
			p.Patch("/projects/{projectId}", h.UpdateProject)
			p.Delete("/projects/{projectId}", h.DeleteProject)

			// GitHub Integration
			p.Get("/workspaces/{workspaceId}/github", h.GetWorkspaceGitHubStatus)
			p.Put("/workspaces/{workspaceId}/github", h.ConnectWorkspaceGitHub)
			p.Delete("/workspaces/{workspaceId}/github", h.DisconnectWorkspaceGitHub)
			p.Get("/workspaces/{workspaceId}/github/repos", h.ListWorkspaceGitHubRepos)
			p.Get("/workspaces/{workspaceId}/github/projects", h.ListWorkspaceGitHubProjects)
			p.Post("/workspaces/{workspaceId}/github/import-project", h.ImportGitHubAsProject)
			p.Put("/projects/{projectId}/github/link", h.LinkProjectGitHub)
			p.Post("/projects/{projectId}/github/sync", h.SyncProjectGitHub)

			// Jira Integration
			p.Get("/workspaces/{workspaceId}/jira", h.GetWorkspaceJiraStatus)
			p.Put("/workspaces/{workspaceId}/jira", h.ConnectWorkspaceJira)
			p.Delete("/workspaces/{workspaceId}/jira", h.DisconnectWorkspaceJira)
			p.Get("/workspaces/{workspaceId}/jira/projects", h.ListWorkspaceJiraProjects)
			p.Post("/workspaces/{workspaceId}/jira/import-project", h.ImportJiraAsProject)
			p.Put("/projects/{projectId}/jira/link", h.LinkProjectJira)
			p.Post("/projects/{projectId}/jira/sync", h.SyncProjectJira)

			// Tasks, Subtasks & Comments
			p.Get("/projects/{projectId}/tasks", h.ListProjectTasks)
			p.Post("/projects/{projectId}/tasks", h.CreateTask)
			p.Get("/tasks/mine", h.ListMyTasks)
			p.Get("/tasks/{taskId}", h.GetTaskDetail)
			p.Patch("/tasks/{taskId}", h.UpdateTask)
			p.Patch("/tasks/{taskId}/move", h.MoveTask)
			p.Delete("/tasks/{taskId}", h.DeleteTask)
			p.Post("/tasks/{taskId}/subtasks", h.CreateSubtask)
			p.Patch("/subtasks/{subtaskId}/toggle", h.ToggleSubtask)
			p.Delete("/subtasks/{subtaskId}", h.DeleteSubtask)
			p.Post("/tasks/{taskId}/comments", h.CreateTaskComment)

			// Statistics
			p.Get("/stats", h.GetStats)
		})
	})

	logger.Info("API routes initialized")
	return r
}

// csrfOriginCheck blocks cross-origin state-changing requests when an Origin header is present.
func csrfOriginCheck(allowedOriginsCSV string) func(http.Handler) http.Handler {
	allowed := map[string]bool{}
	for _, o := range strings.Split(allowedOriginsCSV, ",") {
		o = strings.TrimSpace(o)
		if o != "" {
			allowed[o] = true
		}
	}
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.Method == http.MethodPost || r.Method == http.MethodPut || r.Method == http.MethodPatch || r.Method == http.MethodDelete {
				if origin := r.Header.Get("Origin"); origin != "" && !allowed[origin] {
					w.Header().Set("Content-Type", "application/json")
					w.WriteHeader(http.StatusForbidden)
					_, _ = w.Write([]byte(`{"error":"cross-origin request blocked"}`))
					return
				}
			}
			next.ServeHTTP(w, r)
		})
	}
}
