package migrations

import _ "embed"

//go:embed 001_initial_schema.sql
var InitialSchema string

//go:embed 002_github_integration.sql
var GitHubSchema string
