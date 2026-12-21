package seed

import (
	"context"
	"log/slog"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/sametakbal/taskcore/api/internal/auth"
	"github.com/sametakbal/taskcore/api/internal/db"
	"github.com/sametakbal/taskcore/api/internal/db/sqlc"
)

func RunIfEmpty(ctx context.Context, store *db.Store, logger *slog.Logger) error {
	count, err := store.Queries.CountUsers(ctx)
	if err != nil || count > 0 {
		return err
	}

	logger.Info("seeding initial demo data for TaskCore")

	passHash, err := auth.HashPassword("Password123!")
	if err != nil {
		return err
	}

	sara, err := store.Queries.CreateUser(ctx, sqlc.CreateUserParams{
		FullName:     "Sara Akbal",
		Username:     "sara",
		Email:        "sara@taskcore.dev",
		PasswordHash: passHash,
		About:        "Product Design Lead & Workspace Owner",
		AvatarColor:  "#6366f1",
	})
	if err != nil {
		return err
	}

	alex, err := store.Queries.CreateUser(ctx, sqlc.CreateUserParams{
		FullName:     "Alexandra Chen",
		Username:     "alexandra",
		Email:        "alexandra@taskcore.dev",
		PasswordHash: passHash,
		About:        "Senior UX Designer",
		AvatarColor:  "#0ea5e9",
	})
	if err != nil {
		return err
	}

	mophia, err := store.Queries.CreateUser(ctx, sqlc.CreateUserParams{
		FullName:     "Mophia Rivera",
		Username:     "mophia",
		Email:        "mophia@taskcore.dev",
		PasswordHash: passHash,
		About:        "Frontend Engineer & Accessibility Specialist",
		AvatarColor:  "#10b981",
	})
	if err != nil {
		return err
	}

	designWS, err := store.Queries.CreateWorkspace(ctx, sqlc.CreateWorkspaceParams{
		Name:      "Design Team",
		Slug:      "design-team",
		Icon:      "palette",
		Color:     "#2563eb",
		IsPrivate: false,
		OwnerID:   sara.ID,
	})
	if err != nil {
		return err
	}

	devWS, err := store.Queries.CreateWorkspace(ctx, sqlc.CreateWorkspaceParams{
		Name:      "Development Deck",
		Slug:      "development-deck",
		Icon:      "code",
		Color:     "#10b981",
		IsPrivate: false,
		OwnerID:   sara.ID,
	})
	if err != nil {
		return err
	}

	labWS, err := store.Queries.CreateWorkspace(ctx, sqlc.CreateWorkspaceParams{
		Name:      "Innovation Lab",
		Slug:      "innovation-lab",
		Icon:      "sparkles",
		Color:     "#8b5cf6",
		IsPrivate: true,
		OwnerID:   sara.ID,
	})
	if err != nil {
		return err
	}

	for _, wsID := range []uuid.UUID{designWS.ID, devWS.ID, labWS.ID} {
		_ = store.Queries.UpsertWorkspaceMember(ctx, sqlc.UpsertWorkspaceMemberParams{
			WorkspaceID: wsID,
			UserID:      sara.ID,
			Role:        "owner",
			Status:      "accepted",
		})
	}
	for _, uid := range []uuid.UUID{alex.ID, mophia.ID} {
		_ = store.Queries.UpsertWorkspaceMember(ctx, sqlc.UpsertWorkspaceMemberParams{
			WorkspaceID: designWS.ID,
			UserID:      uid,
			Role:        "member",
			Status:      "accepted",
			InvitedBy:   uuid.NullUUID{UUID: sara.ID, Valid: true},
		})
		_ = store.Queries.UpsertWorkspaceMember(ctx, sqlc.UpsertWorkspaceMemberParams{
			WorkspaceID: devWS.ID,
			UserID:      uid,
			Role:        "member",
			Status:      "accepted",
			InvitedBy:   uuid.NullUUID{UUID: sara.ID, Valid: true},
		})
	}

	designProject, err := store.Queries.CreateProject(ctx, sqlc.CreateProjectParams{
		WorkspaceID: designWS.ID,
		Title:       "TaskCore - Design Tasks",
		Description: "Manage projects by assigning owners, setting timelines, and tracking progress.",
		GoalDate:    pgtype.Date{Time: time.Now().AddDate(0, 1, 0), Valid: true},
		CreatedBy:   sara.ID,
	})
	if err != nil {
		return err
	}

	devProject, err := store.Queries.CreateProject(ctx, sqlc.CreateProjectParams{
		WorkspaceID: devWS.ID,
		Title:       "Go API & React v2",
		Description: "Core platform migration to Go, PostgreSQL, and modern React Kanban board.",
		GoalDate:    pgtype.Date{Time: time.Now().AddDate(0, 2, 0), Valid: true},
		CreatedBy:   sara.ID,
	})
	if err != nil {
		return err
	}

	_, _ = store.Queries.CreateProject(ctx, sqlc.CreateProjectParams{
		WorkspaceID: labWS.ID,
		Title:       "AI Workflow Prototypes",
		Description: "Private research board for smart triage and automated sprint summaries.",
		CreatedBy:   sara.ID,
	})

	type seedTask struct {
		projectID uuid.UUID
		title     string
		desc      string
		status    string
		pos       int32
		dueDays   int
		doneDays  *int
		assignees []uuid.UUID
		subtasks  []struct {
			title string
			done  bool
		}
		comment string
	}

	daysAgo := func(d int) *int { return &d }

	tasks := []seedTask{
		{
			projectID: designProject.ID,
			title:     "Sketching Design",
			desc:      "The goal is to quickly capture your ideas and concepts on paper or digitally.",
			status:    "todo",
			pos:       0,
			dueDays:   7,
			assignees: []uuid.UUID{sara.ID, alex.ID, mophia.ID},
			subtasks: []struct {
				title string
				done  bool
			}{
				{"Audit current navigation hierarchy", true},
				{"Draft low-fidelity sidebar rail", false},
				{"Explore card density variations", false},
				{"Review sketches with team", false},
			},
			comment: "Initial sketches are ready for tomorrow's critique.",
		},
		{
			projectID: designProject.ID,
			title:     "Information Architecture",
			desc:      "Develop basic layouts to structure content and navigation effectively.",
			status:    "todo",
			pos:       1,
			dueDays:   14,
			assignees: []uuid.UUID{alex.ID, mophia.ID},
			subtasks: []struct {
				title string
				done  bool
			}{
				{"Map workspace and project routes", true},
				{"Define member invitation flow", false},
				{"Document keyboard shortcuts", false},
				{"Validate empty states", false},
			},
		},
		{
			projectID: designProject.ID,
			title:     "Wireframing",
			desc:      "Develop basic layouts to structure content and navigation effectively.",
			status:    "in_progress",
			pos:       0,
			dueDays:   10,
			assignees: []uuid.UUID{alex.ID},
			subtasks: []struct {
				title string
				done  bool
			}{
				{"Desktop 4-column board frame", true},
				{"Task detail dialog wireframe", true},
				{"Statistics dashboard layout", false},
				{"Mobile responsive drawer", false},
				{"Empty board onboarding card", false},
			},
			comment: "Desktop frames are done, working on statistics cards next.",
		},
		{
			projectID: designProject.ID,
			title:     "Prototyping",
			desc:      "Create interactive models to test user flows and gather early feedback.",
			status:    "in_progress",
			pos:       1,
			dueDays:   18,
			assignees: []uuid.UUID{sara.ID, alex.ID, mophia.ID},
			subtasks: []struct {
				title string
				done  bool
			}{
				{"Drag-and-drop card elevation", false},
				{"Inline quick-add flow", false},
				{"Workspace switcher transition", false},
			},
		},
		{
			projectID: designProject.ID,
			title:     "Prototype Testing",
			desc:      "Test user flows to identify usability issues and collect structured feedback.",
			status:    "review",
			pos:       0,
			dueDays:   12,
			assignees: []uuid.UUID{sara.ID, mophia.ID},
			subtasks: []struct {
				title string
				done  bool
			}{
				{"Prepare 5 usability scenarios", true},
				{"Run 4 user sessions", false},
				{"Synthesize top friction points", false},
			},
		},
		{
			projectID: designProject.ID,
			title:     "UI Refinement",
			desc:      "Enhance visual elements based on feedback to improve user experience.",
			status:    "review",
			pos:       1,
			dueDays:   20,
			assignees: []uuid.UUID{alex.ID, mophia.ID},
			subtasks: []struct {
				title string
				done  bool
			}{
				{"Harmonize status badge contrast", true},
				{"Refine progress bar thickness", true},
				{"Polish avatar ring borders", true},
				{"Verify focus-visible rings", false},
				{"Audit spacing tokens", false},
			},
		},
		{
			projectID: designProject.ID,
			title:     "Accessibility Audit",
			desc:      "Evaluate the design for WCAG AA compliance and ensure keyboard inclusivity.",
			status:    "review",
			pos:       2,
			dueDays:   25,
			assignees: []uuid.UUID{sara.ID, alex.ID, mophia.ID},
			subtasks: []struct {
				title string
				done  bool
			}{
				{"Native modal dialog keyboard flow", true},
				{"Form autofill and :user-invalid states", true},
				{"Color contrast check on pills", false},
				{"Screen reader landmark check", false},
			},
		},
		{
			projectID: designProject.ID,
			title:     "Design System Tokens",
			desc:      "Build interactive color, typography, and spacing tokens for consistent UX flows.",
			status:    "completed",
			pos:       0,
			dueDays:   -1,
			doneDays:  daysAgo(0),
			assignees: []uuid.UUID{sara.ID, alex.ID},
			subtasks: []struct {
				title string
				done  bool
			}{
				{"Neutral slate surface scale", true},
				{"Status semantic palette", true},
				{"Inter typography hierarchy", true},
				{"Card border & shadow tokens", true},
			},
			comment: "Published and synced with Tailwind v4 theme variables.",
		},
		{
			projectID: devProject.ID,
			title:     "Argon2id Auth & Sessions",
			desc:      "Replace legacy plaintext passwords with Argon2id hashing and HttpOnly session cookies.",
			status:    "completed",
			pos:       0,
			dueDays:   -2,
			doneDays:  daysAgo(1),
			assignees: []uuid.UUID{sara.ID, mophia.ID},
			subtasks: []struct {
				title string
				done  bool
			}{
				{"Password hashing with unit tests", true},
				{"Session table and cookie middleware", true},
			},
		},
		{
			projectID: devProject.ID,
			title:     "PostgreSQL sqlc Queries",
			desc:      "Eliminate N+1 queries and Singleton DbContext with pooled pgx/v5 and sqlc.",
			status:    "completed",
			pos:       1,
			dueDays:   -1,
			doneDays:  daysAgo(2),
			assignees: []uuid.UUID{mophia.ID},
			subtasks: []struct {
				title string
				done  bool
			}{
				{"Schema migrations", true},
				{"Typed CRUD & stats queries", true},
			},
		},
		{
			projectID: devProject.ID,
			title:     "Kanban Drag-and-Drop Sync",
			desc:      "Wire @dnd-kit column moves to PATCH /api/tasks/{id}/move with optimistic cache updates.",
			status:    "in_progress",
			pos:       0,
			dueDays:   5,
			assignees: []uuid.UUID{sara.ID, alex.ID},
			subtasks: []struct {
				title string
				done  bool
			}{
				{"Sortable cards inside columns", true},
				{"Cross-column drop handler", false},
			},
		},
	}

	for _, st := range tasks {
		now := time.Now().UTC()
		var startedAt, completedAt *time.Time
		if st.status == "in_progress" || st.status == "review" {
			t := now.AddDate(0, 0, -2)
			startedAt = &t
		}
		if st.status == "completed" {
			d := 0
			if st.doneDays != nil {
				d = *st.doneDays
			}
			c := now.AddDate(0, 0, -d)
			s := c.AddDate(0, 0, -2)
			startedAt = &s
			completedAt = &c
		}

		created, err := store.Queries.CreateTask(ctx, sqlc.CreateTaskParams{
			ProjectID:   st.projectID,
			Title:       st.title,
			Description: st.desc,
			Status:      st.status,
			Position:    st.pos,
			DueDate:     pgtype.Date{Time: now.AddDate(0, 0, st.dueDays), Valid: true},
			StartedAt:   startedAt,
			CompletedAt: completedAt,
			CreatedBy:   sara.ID,
		})
		if err != nil {
			return err
		}

		for _, aid := range st.assignees {
			_ = store.Queries.AddTaskAssignee(ctx, sqlc.AddTaskAssigneeParams{
				TaskID: created.ID,
				UserID: aid,
			})
		}

		for _, sub := range st.subtasks {
			createdSub, err := store.Queries.CreateSubtask(ctx, sqlc.CreateSubtaskParams{
				TaskID: created.ID,
				Title:  sub.title,
			})
			if err == nil && sub.done {
				_, _ = store.Queries.ToggleSubtask(ctx, createdSub.ID)
			}
		}

		if st.comment != "" {
			_, _ = store.Queries.CreateTaskComment(ctx, sqlc.CreateTaskCommentParams{
				TaskID: created.ID,
				UserID: alex.ID,
				Body:   st.comment,
			})
		}
	}

	_ = store.Queries.CreateActivityLog(ctx, sqlc.CreateActivityLogParams{
		WorkspaceID: designWS.ID,
		ProjectID:   uuid.NullUUID{UUID: designProject.ID, Valid: true},
		ActorID:     sara.ID,
		Action:      "created_project",
		EntityTitle: designProject.Title,
	})
	_ = store.Queries.CreateActivityLog(ctx, sqlc.CreateActivityLogParams{
		WorkspaceID: designWS.ID,
		ProjectID:   uuid.NullUUID{UUID: designProject.ID, Valid: true},
		ActorID:     alex.ID,
		Action:      "moved_task_completed",
		EntityTitle: "Design System Tokens",
	})

	logger.Info("demo seed complete", "demoEmail", "sara@taskcore.dev", "demoPassword", "Password123!")
	return nil
}
