package db

import (
	"context"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/sametakbal/taskcore/api/internal/db/sqlc"
	"github.com/sametakbal/taskcore/api/migrations"
)

type Store struct {
	Pool    *pgxpool.Pool
	Queries *sqlc.Queries
}

func Connect(ctx context.Context, databaseURL string) (*Store, error) {
	cfg, err := pgxpool.ParseConfig(databaseURL)
	if err != nil {
		return nil, fmt.Errorf("parse database url: %w", err)
	}
	cfg.MaxConns = 15
	cfg.MinConns = 2
	cfg.MaxConnLifetime = 30 * time.Minute

	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		return nil, fmt.Errorf("create pool: %w", err)
	}

	pingCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	if err := pool.Ping(pingCtx); err != nil {
		pool.Close()
		return nil, fmt.Errorf("ping database: %w", err)
	}

	return &Store{
		Pool:    pool,
		Queries: sqlc.New(pool),
	}, nil
}

func (s *Store) Migrate(ctx context.Context) error {
	if _, err := s.Pool.Exec(ctx, migrations.InitialSchema); err != nil {
		return fmt.Errorf("apply initial schema: %w", err)
	}
	if _, err := s.Pool.Exec(ctx, migrations.GitHubSchema); err != nil {
		return fmt.Errorf("apply github integration schema: %w", err)
	}
	if _, err := s.Pool.Exec(ctx, migrations.JiraSchema); err != nil {
		return fmt.Errorf("apply jira integration schema: %w", err)
	}
	return nil
}

func (s *Store) Close() {
	s.Pool.Close()
}
