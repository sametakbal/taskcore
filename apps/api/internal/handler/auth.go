package handler

import (
	"errors"
	"net/http"
	"net/mail"
	"regexp"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/sametakbal/taskcore/api/internal/auth"
	"github.com/sametakbal/taskcore/api/internal/db/sqlc"
)

var avatarPalette = []string{
	"#6366f1", "#2563eb", "#0ea5e9", "#10b981", "#f59e0b", "#ec4899", "#8b5cf6",
}

var nonAlnum = regexp.MustCompile(`[^a-z0-9]+`)

func slugify(s string) string {
	s = strings.ToLower(strings.TrimSpace(s))
	s = nonAlnum.ReplaceAllString(s, "-")
	s = strings.Trim(s, "-")
	if s == "" {
		return "workspace"
	}
	return s
}

func pickAvatarColor(seed string) string {
	sum := 0
	for _, r := range seed {
		sum += int(r)
	}
	return avatarPalette[sum%len(avatarPalette)]
}

type registerRequest struct {
	FullName string `json:"fullName"`
	Username string `json:"username"`
	Email    string `json:"email"`
	Password string `json:"password"`
}

func (h *Handler) Register(w http.ResponseWriter, r *http.Request) {
	var req registerRequest
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}

	req.FullName = strings.TrimSpace(req.FullName)
	req.Email = strings.TrimSpace(strings.ToLower(req.Email))
	req.Username = strings.TrimSpace(strings.ToLower(req.Username))

	if req.FullName == "" {
		writeError(w, http.StatusBadRequest, "full name is required")
		return
	}
	if _, err := mail.ParseAddress(req.Email); err != nil {
		writeError(w, http.StatusBadRequest, "valid email address is required")
		return
	}
	if req.Username == "" {
		localPart := strings.Split(req.Email, "@")[0]
		req.Username = slugify(localPart) + "-" + uuid.NewString()[:4]
	}

	hash, err := auth.HashPassword(req.Password)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	created, err := h.Store.Queries.CreateUser(r.Context(), sqlc.CreateUserParams{
		FullName:     req.FullName,
		Username:     req.Username,
		Email:        req.Email,
		PasswordHash: hash,
		About:        "",
		AvatarColor:  pickAvatarColor(req.Email),
	})
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			writeError(w, http.StatusConflict, "an account with that email or username already exists")
			return
		}
		writeError(w, http.StatusInternalServerError, "could not create account")
		return
	}

	// Create a default personal workspace and starter project so the user lands directly on a usable board
	ws, err := h.Store.Queries.CreateWorkspace(r.Context(), sqlc.CreateWorkspaceParams{
		Name:      "Personal Space",
		Slug:      "personal-space",
		Icon:      "layers",
		Color:     "#2563eb",
		IsPrivate: false,
		OwnerID:   created.ID,
	})
	if err == nil {
		_ = h.Store.Queries.UpsertWorkspaceMember(r.Context(), sqlc.UpsertWorkspaceMemberParams{
			WorkspaceID: ws.ID,
			UserID:      created.ID,
			Role:        "owner",
			Status:      "accepted",
		})
		_, _ = h.Store.Queries.CreateProject(r.Context(), sqlc.CreateProjectParams{
			WorkspaceID: ws.ID,
			Title:       "Getting Started",
			Description: "Manage projects by assigning owners, setting timelines, and tracking progress.",
			CreatedBy:   created.ID,
		})
	}

	if err := h.issueSession(w, r, created.ID); err != nil {
		writeError(w, http.StatusInternalServerError, "could not create session")
		return
	}

	writeJSON(w, http.StatusCreated, auth.User{
		ID:          created.ID,
		FullName:    created.FullName,
		Username:    created.Username,
		Email:       created.Email,
		About:       created.About,
		AvatarColor: created.AvatarColor,
		CreatedAt:   created.CreatedAt,
	})
}

type loginRequest struct {
	Identifier string `json:"identifier"`
	Password   string `json:"password"`
}

func (h *Handler) Login(w http.ResponseWriter, r *http.Request) {
	var req loginRequest
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}

	req.Identifier = strings.TrimSpace(req.Identifier)
	if req.Identifier == "" || req.Password == "" {
		writeError(w, http.StatusBadRequest, "email/username and password are required")
		return
	}

	u, err := h.Store.Queries.GetUserAuthByIdentifier(r.Context(), req.Identifier)
	if err != nil || !auth.VerifyPassword(req.Password, u.PasswordHash) {
		writeError(w, http.StatusUnauthorized, "invalid credentials")
		return
	}

	if err := h.issueSession(w, r, u.ID); err != nil {
		writeError(w, http.StatusInternalServerError, "could not create session")
		return
	}

	writeJSON(w, http.StatusOK, auth.User{
		ID:          u.ID,
		FullName:    u.FullName,
		Username:    u.Username,
		Email:       u.Email,
		About:       u.About,
		AvatarColor: u.AvatarColor,
		CreatedAt:   u.CreatedAt,
	})
}

func (h *Handler) Logout(w http.ResponseWriter, r *http.Request) {
	if cookie, err := r.Cookie(auth.SessionCookieName); err == nil && cookie.Value != "" {
		_ = h.Store.Queries.DeleteSession(r.Context(), auth.HashToken(cookie.Value))
	}
	auth.ClearSessionCookie(w, h.CookieSecure)
	writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
}

func (h *Handler) Me(w http.ResponseWriter, r *http.Request) {
	u, ok := auth.UserFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "not authenticated")
		return
	}
	writeJSON(w, http.StatusOK, u)
}

type updateProfileRequest struct {
	FullName string `json:"fullName"`
	Username string `json:"username"`
	About    string `json:"about"`
}

func (h *Handler) UpdateProfile(w http.ResponseWriter, r *http.Request) {
	user := mustUser(r)
	var req updateProfileRequest
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}

	req.FullName = strings.TrimSpace(req.FullName)
	req.Username = strings.TrimSpace(strings.ToLower(req.Username))
	if req.FullName == "" || req.Username == "" {
		writeError(w, http.StatusBadRequest, "full name and username are required")
		return
	}

	updated, err := h.Store.Queries.UpdateUserProfile(r.Context(), sqlc.UpdateUserProfileParams{
		ID:       user.ID,
		FullName: req.FullName,
		Username: req.Username,
		About:    strings.TrimSpace(req.About),
	})
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			writeError(w, http.StatusConflict, "username is already taken")
			return
		}
		writeError(w, http.StatusInternalServerError, "could not update profile")
		return
	}

	writeJSON(w, http.StatusOK, auth.User{
		ID:          updated.ID,
		FullName:    updated.FullName,
		Username:    updated.Username,
		Email:       updated.Email,
		About:       updated.About,
		AvatarColor: updated.AvatarColor,
		CreatedAt:   updated.CreatedAt,
	})
}

type changePasswordRequest struct {
	CurrentPassword string `json:"currentPassword"`
	NewPassword     string `json:"newPassword"`
}

func (h *Handler) ChangePassword(w http.ResponseWriter, r *http.Request) {
	user := mustUser(r)
	var req changePasswordRequest
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}

	dbUser, err := h.Store.Queries.GetUserAuthByID(r.Context(), user.ID)
	if err != nil || !auth.VerifyPassword(req.CurrentPassword, dbUser.PasswordHash) {
		writeError(w, http.StatusBadRequest, "current password is incorrect")
		return
	}

	hash, err := auth.HashPassword(req.NewPassword)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	if err := h.Store.Queries.UpdateUserPassword(r.Context(), sqlc.UpdateUserPasswordParams{
		ID:           user.ID,
		PasswordHash: hash,
	}); err != nil {
		writeError(w, http.StatusInternalServerError, "could not update password")
		return
	}

	writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
}

func (h *Handler) SearchUsers(w http.ResponseWriter, r *http.Request) {
	user := mustUser(r)
	q := strings.TrimSpace(r.URL.Query().Get("q"))
	rows, err := h.Store.Queries.SearchUsers(r.Context(), sqlc.SearchUsersParams{
		ID:      user.ID,
		Column2: pgtype.Text{String: q, Valid: true},
	})
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not search users")
		return
	}

	res := make([]auth.User, 0, len(rows))
	for _, row := range rows {
		res = append(res, auth.User{
			ID:          row.ID,
			FullName:    row.FullName,
			Username:    row.Username,
			Email:       row.Email,
			About:       row.About,
			AvatarColor: row.AvatarColor,
			CreatedAt:   row.CreatedAt,
		})
	}
	writeJSON(w, http.StatusOK, res)
}

func (h *Handler) issueSession(w http.ResponseWriter, r *http.Request, userID uuid.UUID) error {
	raw, hash, err := auth.GenerateSessionToken()
	if err != nil {
		return err
	}
	if err := h.Store.Queries.CreateSession(r.Context(), sqlc.CreateSessionParams{
		TokenHash: hash,
		UserID:    userID,
		ExpiresAt: time.Now().UTC().Add(auth.SessionTTL),
	}); err != nil {
		return err
	}
	auth.SetSessionCookie(w, raw, h.CookieSecure)
	return nil
}
