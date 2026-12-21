package auth

import "testing"

func TestHashAndVerifyPassword(t *testing.T) {
	hash, err := HashPassword("StrongPass123!")
	if err != nil {
		t.Fatalf("unexpected error hashing password: %v", err)
	}

	if !VerifyPassword("StrongPass123!", hash) {
		t.Fatal("expected valid password to verify")
	}

	if VerifyPassword("WrongPass123!", hash) {
		t.Fatal("expected wrong password to fail verification")
	}

	if _, err := HashPassword("short"); err == nil {
		t.Fatal("expected error for short password")
	}
}
