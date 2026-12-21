package handler

import (
	"testing"
	"time"
)

func TestStatusTimestamps(t *testing.T) {
	started, completed := statusTimestamps("todo", nil)
	if started != nil || completed != nil {
		t.Fatalf("expected nil timestamps for todo, got started=%v completed=%v", started, completed)
	}

	started, completed = statusTimestamps("in_progress", nil)
	if started == nil || completed != nil {
		t.Fatalf("expected started non-nil and completed nil for in_progress")
	}

	earlier := time.Now().UTC().Add(-24 * time.Hour)
	started2, completed2 := statusTimestamps("review", &earlier)
	if started2 == nil || !started2.Equal(earlier) || completed2 != nil {
		t.Fatalf("expected existing started time to be preserved on review")
	}

	started3, completed3 := statusTimestamps("completed", &earlier)
	if started3 == nil || !started3.Equal(earlier) || completed3 == nil {
		t.Fatalf("expected completed timestamp to be set and started preserved")
	}
}

func TestIsValidTaskStatus(t *testing.T) {
	for _, valid := range []string{"todo", "in_progress", "review", "completed"} {
		if !isValidTaskStatus(valid) {
			t.Errorf("expected %q to be valid", valid)
		}
	}
	for _, invalid := range []string{"", "done", "archived", "NotStarted"} {
		if isValidTaskStatus(invalid) {
			t.Errorf("expected %q to be invalid", invalid)
		}
	}
}
