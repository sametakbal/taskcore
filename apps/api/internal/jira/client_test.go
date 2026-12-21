package jira

import (
	"encoding/json"
	"testing"
)

func TestNormalizeSiteURL(t *testing.T) {
	got, err := NormalizeSiteURL("myteam.atlassian.net/")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if got != "https://myteam.atlassian.net" {
		t.Fatalf("got %q, want https://myteam.atlassian.net", got)
	}

	if _, err := NormalizeSiteURL("   "); err == nil {
		t.Fatal("expected error for blank site URL")
	}
}

func TestMapStatus(t *testing.T) {
	cases := []struct {
		name string
		cat  string
		want string
	}{
		{"Done", "done", "completed"},
		{"Closed", "new", "completed"},
		{"In Review", "indeterminate", "review"},
		{"QA Testing", "indeterminate", "review"},
		{"In Progress", "indeterminate", "in_progress"},
		{"Selected for Development", "new", "todo"},
		{"To Do", "new", "todo"},
	}

	for _, tc := range cases {
		if got := MapStatus(tc.name, tc.cat); got != tc.want {
			t.Errorf("MapStatus(%q, %q) = %q, want %q", tc.name, tc.cat, got, tc.want)
		}
	}
}

func TestExtractDescription(t *testing.T) {
	// Plain string (Jira Server v2)
	if got := ExtractDescription(json.RawMessage(`"Plain text description"`)); got != "Plain text description" {
		t.Errorf("unexpected v2 description: %q", got)
	}

	// Null
	if got := ExtractDescription(json.RawMessage(`null`)); got != "" {
		t.Errorf("expected empty for null, got %q", got)
	}

	// Atlassian Document Format (Jira Cloud v3)
	adf := json.RawMessage(`{
		"type": "doc",
		"version": 1,
		"content": [
			{"type": "paragraph", "content": [{"type": "text", "text": "Build Jira sync"}]},
			{"type": "paragraph", "content": [{"type": "text", "text": "Map statuses cleanly"}]}
		]
	}`)
	want := "Build Jira sync\nMap statuses cleanly"
	if got := ExtractDescription(adf); got != want {
		t.Errorf("got %q, want %q", got, want)
	}
}
