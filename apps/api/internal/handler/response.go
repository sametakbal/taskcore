package handler

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/sametakbal/taskcore/api/internal/auth"
	"github.com/sametakbal/taskcore/api/internal/db"
	"github.com/sametakbal/taskcore/api/internal/db/sqlc"
)

type Handler struct {
	Store         *db.Store
	CookieSecure  bool
	EncryptionKey string
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}

func writeError(w http.ResponseWriter, status int, msg string) {
	writeJSON(w, status, map[string]string{"error": msg})
}

func decodeJSON(r *http.Request, dst any) error {
	dec := json.NewDecoder(http.MaxBytesReader(nil, r.Body, 1<<20))
	dec.DisallowUnknownFields()
	if err := dec.Decode(dst); err != nil {
		return err
	}
	return nil
}

func parseUUIDParam(r *http.Request, name string) (uuid.UUID, error) {
	return uuid.Parse(chi.URLParam(r, name))
}

func parseDate(raw *string) (pgtype.Date, error) {
	if raw == nil || strings.TrimSpace(*raw) == "" {
		return pgtype.Date{Valid: false}, nil
	}
	t, err := time.Parse("2006-01-02", strings.TrimSpace(*raw))
	if err != nil {
		return pgtype.Date{}, err
	}
	return pgtype.Date{Time: t, Valid: true}, nil
}

func formatDate(d pgtype.Date) *string {
	if !d.Valid {
		return nil
	}
	s := d.Time.Format("2006-01-02")
	return &s
}

func int4Ptr(v pgtype.Int4) *int32 {
	if !v.Valid {
		return nil
	}
	n := v.Int32
	return &n
}

func textPtr(v pgtype.Text) *string {
	if !v.Valid || v.String == "" {
		return nil
	}
	s := v.String
	return &s
}

func (h *Handler) requireWorkspaceMember(ctx context.Context, workspaceID, userID uuid.UUID) (sqlc.WorkspaceMember, error) {
	m, err := h.Store.Queries.GetWorkspaceMember(ctx, sqlc.GetWorkspaceMemberParams{
		WorkspaceID: workspaceID,
		UserID:      userID,
	})
	if err != nil {
		return sqlc.WorkspaceMember{}, err
	}
	if m.Status != "accepted" {
		return sqlc.WorkspaceMember{}, pgx.ErrNoRows
	}
	return m, nil
}

func isValidTaskStatus(status string) bool {
	switch status {
	case "todo", "in_progress", "review", "completed":
		return true
	default:
		return false
	}
}

func statusTimestamps(status string, currentStarted *time.Time) (startedAt *time.Time, completedAt *time.Time) {
	now := time.Now().UTC()
	switch status {
	case "todo":
		return nil, nil
	case "in_progress", "review":
		if currentStarted != nil {
			return currentStarted, nil
		}
		return &now, nil
	case "completed":
		s := currentStarted
		if s == nil {
			s = &now
		}
		return s, &now
	default:
		return currentStarted, nil
	}
}

func mustUser(r *http.Request) *auth.User {
	u, _ := auth.UserFromContext(r.Context())
	return u
}

func isNotFound(err error) bool {
	return errors.Is(err, pgx.ErrNoRows)
}
