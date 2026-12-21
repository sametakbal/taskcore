package config

import (
	"os"
	"strconv"
)

type Config struct {
	Port          string
	DatabaseURL   string
	CORSOrigin    string
	CookieSecure  bool
	SeedDemo      bool
	EncryptionKey string
}

func Load() Config {
	return Config{
		Port:          getEnv("PORT", "8080"),
		DatabaseURL:   getEnv("DATABASE_URL", "postgres://taskcore:taskcore_dev_password@localhost:5432/taskcore?sslmode=disable"),
		CORSOrigin:    getEnv("CORS_ORIGIN", "http://localhost:5173"),
		CookieSecure:  getEnvBool("COOKIE_SECURE", false),
		SeedDemo:      getEnvBool("SEED_DEMO", true),
		EncryptionKey: getEnv("APP_ENCRYPTION_KEY", "taskcore-dev-encryption-key-change-in-production"),
	}
}

func getEnv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

func getEnvBool(key string, fallback bool) bool {
	if v := os.Getenv(key); v != "" {
		parsed, err := strconv.ParseBool(v)
		if err == nil {
			return parsed
		}
	}
	return fallback
}
