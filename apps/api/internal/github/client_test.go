package github

import "testing"

func TestMapStatus(t *testing.T) {
	tests := []struct {
		projectStatus string
		issueState    string
		labels        []string
		want          string
	}{
		{"Done", "open", nil, "completed"},
		{"In Review", "open", nil, "review"},
		{"In Progress", "open", nil, "in_progress"},
		{"Todo", "open", nil, "todo"},
		{"", "closed", nil, "completed"},
		{"", "open", []string{"bug", "in-progress"}, "in_progress"},
		{"", "open", []string{"needs review"}, "review"},
		{"", "open", []string{"enhancement"}, "todo"},
	}

	for _, tc := range tests {
		got := MapStatus(tc.projectStatus, tc.issueState, tc.labels)
		if got != tc.want {
			t.Errorf("MapStatus(%q, %q, %v) = %q, want %q", tc.projectStatus, tc.issueState, tc.labels, got, tc.want)
		}
	}
}

func TestExtractChecklist(t *testing.T) {
	md := `Implement GitHub sync:
- [x] Encrypt PAT with AES-GCM
- [ ] Add Kanban issue badges
* [X] Support two-way status close/reopen
Regular bullet item`

	got := ExtractChecklist(md)
	if len(got) != 3 {
		t.Fatalf("expected 3 checklist items, got %d", len(got))
	}
	if !got[0].IsCompleted || got[0].Title != "Encrypt PAT with AES-GCM" {
		t.Errorf("unexpected item 0: %+v", got[0])
	}
	if got[1].IsCompleted || got[1].Title != "Add Kanban issue badges" {
		t.Errorf("unexpected item 1: %+v", got[1])
	}
	if !got[2].IsCompleted || got[2].Title != "Support two-way status close/reopen" {
		t.Errorf("unexpected item 2: %+v", got[2])
	}
}
