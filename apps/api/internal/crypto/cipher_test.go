package crypto

import "testing"

func TestEncryptDecrypt(t *testing.T) {
	secret := "test-secret-key"
	token := "ghp_1234567890abcdef1234567890abcdef"

	enc, err := Encrypt(token, secret)
	if err != nil {
		t.Fatalf("encrypt failed: %v", err)
	}
	if enc == token {
		t.Fatal("encrypted output must differ from plaintext")
	}

	dec, err := Decrypt(enc, secret)
	if err != nil {
		t.Fatalf("decrypt failed: %v", err)
	}
	if dec != token {
		t.Fatalf("expected %q, got %q", token, dec)
	}

	if _, err := Decrypt(enc, "wrong-secret"); err == nil {
		t.Fatal("expected decryption failure with wrong key")
	}
}
