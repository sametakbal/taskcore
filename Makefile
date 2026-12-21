.PHONY: db-up db-down api web sqlc test build

db-up:
	docker compose up -d postgres mailpit

db-down:
	docker compose down

sqlc:
	cd apps/api && sqlc generate

api:
	cd apps/api && go run ./cmd/server

web:
	cd apps/web && npm run dev

test:
	cd apps/api && go test ./...

build:
	cd apps/api && go build -o bin/taskcore-api ./cmd/server
	cd apps/web && npm run build
