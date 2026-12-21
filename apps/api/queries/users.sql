-- name: CreateUser :one
INSERT INTO users (full_name, username, email, password_hash, about, avatar_color)
VALUES ($1, $2, $3, $4, $5, $6)
RETURNING id, full_name, username, email, about, avatar_color, created_at;

-- name: GetUserAuthByIdentifier :one
SELECT id, full_name, username, email, password_hash, about, avatar_color, created_at
FROM users
WHERE lower(email) = lower($1) OR lower(username) = lower($1)
LIMIT 1;

-- name: GetUserByID :one
SELECT id, full_name, username, email, about, avatar_color, created_at
FROM users
WHERE id = $1;

-- name: GetUserAuthByID :one
SELECT id, full_name, username, email, password_hash, about, avatar_color, created_at
FROM users
WHERE id = $1;

-- name: UpdateUserProfile :one
UPDATE users
SET full_name = $2,
    username = $3,
    about = $4
WHERE id = $1
RETURNING id, full_name, username, email, about, avatar_color, created_at;

-- name: UpdateUserPassword :exec
UPDATE users
SET password_hash = $2
WHERE id = $1;

-- name: SearchUsers :many
SELECT id, full_name, username, email, about, avatar_color, created_at
FROM users
WHERE id <> $1
  AND (
    full_name ILIKE '%' || $2 || '%'
    OR username ILIKE '%' || $2 || '%'
    OR email ILIKE '%' || $2 || '%'
  )
ORDER BY full_name ASC
LIMIT 20;

-- name: CreateSession :exec
INSERT INTO sessions (token_hash, user_id, expires_at)
VALUES ($1, $2, $3);

-- name: GetSessionUser :one
SELECT u.id, u.full_name, u.username, u.email, u.about, u.avatar_color, u.created_at, s.expires_at
FROM sessions s
JOIN users u ON u.id = s.user_id
WHERE s.token_hash = $1 AND s.expires_at > now();

-- name: DeleteSession :exec
DELETE FROM sessions WHERE token_hash = $1;

-- name: DeleteExpiredSessions :exec
DELETE FROM sessions WHERE expires_at <= now();

-- name: CountUsers :one
SELECT count(*) FROM users;
