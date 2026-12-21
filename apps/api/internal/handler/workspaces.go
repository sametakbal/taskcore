package handler

import (
	"net/http"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/sametakbal/taskcore/api/internal/db/sqlc"
)

type workspaceDTO struct {
	ID          uuid.UUID `json:"id"`
	Name        string    `json:"name"`
	Slug        string    `json:"slug"`
	Icon        string    `json:"icon"`
	Color       string    `json:"color"`
	IsPrivate   bool      `json:"isPrivate"`
	OwnerID     uuid.UUID `json:"ownerId"`
	MemberRole  string    `json:"memberRole"`
	MemberCount int64     `json:"memberCount"`
	CreatedAt   time.Time `json:"createdAt"`
}

func (h *Handler) ListWorkspaces(w http.ResponseWriter, r *http.Request) {
	user := mustUser(r)
	rows, err := h.Store.Queries.ListUserWorkspaces(r.Context(), user.ID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not list workspaces")
		return
	}
	out := make([]workspaceDTO, 0, len(rows))
	for _, row := range rows {
		out = append(out, workspaceDTO{
			ID:          row.ID,
			Name:        row.Name,
			Slug:        row.Slug,
			Icon:        row.Icon,
			Color:       row.Color,
			IsPrivate:   row.IsPrivate,
			OwnerID:     row.OwnerID,
			MemberRole:  row.MemberRole,
			MemberCount: row.MemberCount,
			CreatedAt:   row.CreatedAt,
		})
	}
	writeJSON(w, http.StatusOK, out)
}

type createWorkspaceRequest struct {
	Name      string `json:"name"`
	Icon      string `json:"icon"`
	Color     string `json:"color"`
	IsPrivate bool   `json:"isPrivate"`
}

func (h *Handler) CreateWorkspace(w http.ResponseWriter, r *http.Request) {
	user := mustUser(r)
	var req createWorkspaceRequest
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}
	req.Name = strings.TrimSpace(req.Name)
	if req.Name == "" {
		writeError(w, http.StatusBadRequest, "workspace name is required")
		return
	}
	if req.Icon == "" {
		req.Icon = "layers"
	}
	if req.Color == "" {
		req.Color = "#2563eb"
	}

	ws, err := h.Store.Queries.CreateWorkspace(r.Context(), sqlc.CreateWorkspaceParams{
		Name:      req.Name,
		Slug:      slugify(req.Name),
		Icon:      req.Icon,
		Color:     req.Color,
		IsPrivate: req.IsPrivate,
		OwnerID:   user.ID,
	})
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not create workspace")
		return
	}

	if err := h.Store.Queries.UpsertWorkspaceMember(r.Context(), sqlc.UpsertWorkspaceMemberParams{
		WorkspaceID: ws.ID,
		UserID:      user.ID,
		Role:        "owner",
		Status:      "accepted",
	}); err != nil {
		writeError(w, http.StatusInternalServerError, "could not assign owner")
		return
	}

	_, _ = h.Store.Queries.CreateProject(r.Context(), sqlc.CreateProjectParams{
		WorkspaceID: ws.ID,
		Title:       ws.Name + " Tasks",
		Description: "Manage projects by assigning owners, setting timelines, and tracking progress.",
		CreatedBy:   user.ID,
	})

	writeJSON(w, http.StatusCreated, workspaceDTO{
		ID:          ws.ID,
		Name:        ws.Name,
		Slug:        ws.Slug,
		Icon:        ws.Icon,
		Color:       ws.Color,
		IsPrivate:   ws.IsPrivate,
		OwnerID:     ws.OwnerID,
		MemberRole:  "owner",
		MemberCount: 1,
		CreatedAt:   ws.CreatedAt,
	})
}

func (h *Handler) DeleteWorkspace(w http.ResponseWriter, r *http.Request) {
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
	if member.Role != "owner" {
		writeError(w, http.StatusForbidden, "only the workspace owner can delete it")
		return
	}

	if err := h.Store.Queries.DeleteWorkspace(r.Context(), wsID); err != nil {
		writeError(w, http.StatusInternalServerError, "could not delete workspace")
		return
	}
	writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
}

type workspaceMemberDTO struct {
	ID          uuid.UUID `json:"id"`
	FullName    string    `json:"fullName"`
	Username    string    `json:"username"`
	Email       string    `json:"email"`
	About       string    `json:"about"`
	AvatarColor string    `json:"avatarColor"`
	Role        string    `json:"role"`
	Status      string    `json:"status"`
	JoinedAt    time.Time `json:"joinedAt"`
}

func (h *Handler) ListWorkspaceMembers(w http.ResponseWriter, r *http.Request) {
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

	rows, err := h.Store.Queries.ListWorkspaceMembers(r.Context(), wsID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not list members")
		return
	}

	out := make([]workspaceMemberDTO, 0, len(rows))
	for _, row := range rows {
		out = append(out, workspaceMemberDTO{
			ID:          row.ID,
			FullName:    row.FullName,
			Username:    row.Username,
			Email:       row.Email,
			About:       row.About,
			AvatarColor: row.AvatarColor,
			Role:        row.Role,
			Status:      row.Status,
			JoinedAt:    row.JoinedAt,
		})
	}
	writeJSON(w, http.StatusOK, out)
}

type inviteMemberRequest struct {
	Identifier string `json:"identifier"`
	Role       string `json:"role"`
}

func (h *Handler) InviteWorkspaceMember(w http.ResponseWriter, r *http.Request) {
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
		writeError(w, http.StatusForbidden, "only owners or admins can invite members")
		return
	}

	var req inviteMemberRequest
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}
	req.Identifier = strings.TrimSpace(req.Identifier)
	if req.Identifier == "" {
		writeError(w, http.StatusBadRequest, "email or username is required")
		return
	}
	role := req.Role
	if role != "admin" && role != "member" {
		role = "member"
	}

	target, err := h.Store.Queries.GetUserAuthByIdentifier(r.Context(), req.Identifier)
	if err != nil {
		writeError(w, http.StatusNotFound, "user not found")
		return
	}
	if target.ID == user.ID {
		writeError(w, http.StatusBadRequest, "you are already in this workspace")
		return
	}

	if existing, err := h.Store.Queries.GetWorkspaceMember(r.Context(), sqlc.GetWorkspaceMemberParams{
		WorkspaceID: wsID,
		UserID:      target.ID,
	}); err == nil && existing.Status == "accepted" {
		writeError(w, http.StatusConflict, "user is already a member of this workspace")
		return
	}

	if err := h.Store.Queries.UpsertWorkspaceMember(r.Context(), sqlc.UpsertWorkspaceMemberParams{
		WorkspaceID: wsID,
		UserID:      target.ID,
		Role:        role,
		Status:      "pending",
		InvitedBy:   uuid.NullUUID{UUID: user.ID, Valid: true},
	}); err != nil {
		writeError(w, http.StatusInternalServerError, "could not send invitation")
		return
	}

	_ = h.Store.Queries.CreateActivityLog(r.Context(), sqlc.CreateActivityLogParams{
		WorkspaceID: wsID,
		ActorID:     user.ID,
		Action:      "invited_member",
		EntityTitle: target.FullName,
	})

	writeJSON(w, http.StatusCreated, map[string]any{
		"ok":     true,
		"userId": target.ID,
		"name":   target.FullName,
	})
}

func (h *Handler) RemoveWorkspaceMember(w http.ResponseWriter, r *http.Request) {
	user := mustUser(r)
	wsID, err := parseUUIDParam(r, "workspaceId")
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid workspace id")
		return
	}
	targetID, err := parseUUIDParam(r, "userId")
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid user id")
		return
	}

	caller, err := h.requireWorkspaceMember(r.Context(), wsID, user.ID)
	if err != nil {
		writeError(w, http.StatusForbidden, "access denied")
		return
	}
	if targetID != user.ID && caller.Role != "owner" && caller.Role != "admin" {
		writeError(w, http.StatusForbidden, "insufficient permissions")
		return
	}

	ws, err := h.Store.Queries.GetWorkspaceByID(r.Context(), wsID)
	if err != nil {
		writeError(w, http.StatusNotFound, "workspace not found")
		return
	}
	if targetID == ws.OwnerID {
		writeError(w, http.StatusBadRequest, "workspace owner cannot be removed")
		return
	}

	_, err = h.Store.Queries.RemoveWorkspaceMember(r.Context(), sqlc.RemoveWorkspaceMemberParams{
		WorkspaceID: wsID,
		UserID:      targetID,
	})
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not remove member")
		return
	}

	writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
}

type invitationDTO struct {
	WorkspaceID    uuid.UUID `json:"workspaceId"`
	WorkspaceName  string    `json:"workspaceName"`
	WorkspaceColor string    `json:"workspaceColor"`
	Role           string    `json:"role"`
	InvitedByName  string    `json:"invitedByName"`
	InvitedAt      time.Time `json:"invitedAt"`
}

func (h *Handler) ListInvitations(w http.ResponseWriter, r *http.Request) {
	user := mustUser(r)
	rows, err := h.Store.Queries.ListPendingInvitations(r.Context(), user.ID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not list invitations")
		return
	}
	out := make([]invitationDTO, 0, len(rows))
	for _, row := range rows {
		out = append(out, invitationDTO{
			WorkspaceID:    row.WorkspaceID,
			WorkspaceName:  row.WorkspaceName,
			WorkspaceColor: row.WorkspaceColor,
			Role:           row.Role,
			InvitedByName:  row.InvitedByName,
			InvitedAt:      row.InvitedAt,
		})
	}
	writeJSON(w, http.StatusOK, out)
}

func (h *Handler) AcceptInvitation(w http.ResponseWriter, r *http.Request) {
	user := mustUser(r)
	wsID, err := parseUUIDParam(r, "workspaceId")
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid workspace id")
		return
	}
	n, err := h.Store.Queries.AcceptWorkspaceInvitation(r.Context(), sqlc.AcceptWorkspaceInvitationParams{
		WorkspaceID: wsID,
		UserID:      user.ID,
	})
	if err != nil || n == 0 {
		writeError(w, http.StatusNotFound, "invitation not found")
		return
	}
	_ = h.Store.Queries.CreateActivityLog(r.Context(), sqlc.CreateActivityLogParams{
		WorkspaceID: wsID,
		ActorID:     user.ID,
		Action:      "joined_workspace",
		EntityTitle: user.FullName,
	})
	writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
}

func (h *Handler) DeclineInvitation(w http.ResponseWriter, r *http.Request) {
	user := mustUser(r)
	wsID, err := parseUUIDParam(r, "workspaceId")
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid workspace id")
		return
	}
	_, err = h.Store.Queries.RemoveWorkspaceMember(r.Context(), sqlc.RemoveWorkspaceMemberParams{
		WorkspaceID: wsID,
		UserID:      user.ID,
	})
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not decline invitation")
		return
	}
	writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
}

type activityDTO struct {
	ID               uuid.UUID  `json:"id"`
	WorkspaceID      uuid.UUID  `json:"workspaceId"`
	ProjectID        *uuid.UUID `json:"projectId"`
	Action           string     `json:"action"`
	EntityTitle      string     `json:"entityTitle"`
	ActorID          uuid.UUID  `json:"actorId"`
	ActorName        string     `json:"actorName"`
	ActorAvatarColor string     `json:"actorAvatarColor"`
	CreatedAt        time.Time  `json:"createdAt"`
}

func (h *Handler) ListWorkspaceActivity(w http.ResponseWriter, r *http.Request) {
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

	rows, err := h.Store.Queries.ListWorkspaceActivity(r.Context(), wsID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not load activity")
		return
	}
	out := make([]activityDTO, 0, len(rows))
	for _, row := range rows {
		var pid *uuid.UUID
		if row.ProjectID.Valid {
			id := row.ProjectID.UUID
			pid = &id
		}
		out = append(out, activityDTO{
			ID:               row.ID,
			WorkspaceID:      row.WorkspaceID,
			ProjectID:        pid,
			Action:           row.Action,
			EntityTitle:      row.EntityTitle,
			ActorID:          row.ActorID,
			ActorName:        row.ActorName,
			ActorAvatarColor: row.ActorAvatarColor,
			CreatedAt:        row.CreatedAt,
		})
	}
	writeJSON(w, http.StatusOK, out)
}
