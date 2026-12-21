package jira

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"
)

type Client struct {
	httpClient *http.Client
	siteURL    string
	authHeader string
}

// NewClient builds a Jira client supporting both Jira Cloud Basic auth (email + API token)
// and Jira Server/Data Center Personal Access Tokens (Bearer auth when email is empty).
func NewClient(siteURL, email, token string) (*Client, error) {
	normalized, err := NormalizeSiteURL(siteURL)
	if err != nil {
		return nil, err
	}
	var authHeader string
	if strings.TrimSpace(email) != "" {
		raw := strings.TrimSpace(email) + ":" + token
		authHeader = "Basic " + base64.StdEncoding.EncodeToString([]byte(raw))
	} else {
		authHeader = "Bearer " + token
	}
	return &Client{
		httpClient: &http.Client{Timeout: 20 * time.Second},
		siteURL:    normalized,
		authHeader: authHeader,
	}, nil
}

func NormalizeSiteURL(raw string) (string, error) {
	s := strings.TrimSpace(raw)
	if s == "" {
		return "", fmt.Errorf("Jira site URL is required")
	}
	if !strings.HasPrefix(s, "http://") && !strings.HasPrefix(s, "https://") {
		s = "https://" + s
	}
	parsed, err := url.Parse(s)
	if err != nil || parsed.Host == "" {
		return "", fmt.Errorf("invalid Jira site URL")
	}
	return strings.TrimRight(parsed.Scheme+"://"+parsed.Host+parsed.Path, "/"), nil
}

func (c *Client) SiteURL() string {
	return c.siteURL
}

type Myself struct {
	AccountID    string            `json:"accountId"`
	DisplayName  string            `json:"displayName"`
	EmailAddress string            `json:"emailAddress"`
	AvatarURLs   map[string]string `json:"avatarUrls"`
}

type Project struct {
	ID             string            `json:"id"`
	Key            string            `json:"key"`
	Name           string            `json:"name"`
	ProjectTypeKey string            `json:"projectTypeKey"`
	AvatarURLs     map[string]string `json:"avatarUrls"`
}

type Subtask struct {
	Key    string
	Title  string
	IsDone bool
}

type Issue struct {
	Key            string
	Summary        string
	Description    string
	StatusName     string
	StatusCategory string
	DueDate        string
	BrowseURL      string
	Subtasks       []Subtask
}

func (c *Client) doRequest(ctx context.Context, method, path string, body any, out any) (int, error) {
	var bodyReader io.Reader
	if body != nil {
		b, err := json.Marshal(body)
		if err != nil {
			return 0, err
		}
		bodyReader = bytes.NewReader(b)
	}

	req, err := http.NewRequestWithContext(ctx, method, c.siteURL+path, bodyReader)
	if err != nil {
		return 0, err
	}
	req.Header.Set("Authorization", c.authHeader)
	req.Header.Set("Accept", "application/json")
	req.Header.Set("User-Agent", "TaskCore-v2")
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return 0, err
	}
	defer resp.Body.Close()

	if resp.StatusCode >= 400 {
		raw, _ := io.ReadAll(io.LimitReader(resp.Body, 4096))
		var jiraErr struct {
			ErrorMessages []string `json:"errorMessages"`
			Message       string   `json:"message"`
		}
		_ = json.Unmarshal(raw, &jiraErr)
		if len(jiraErr.ErrorMessages) > 0 {
			return resp.StatusCode, fmt.Errorf("jira API (%d): %s", resp.StatusCode, jiraErr.ErrorMessages[0])
		}
		if jiraErr.Message != "" {
			return resp.StatusCode, fmt.Errorf("jira API (%d): %s", resp.StatusCode, jiraErr.Message)
		}
		return resp.StatusCode, fmt.Errorf("jira API returned HTTP %d", resp.StatusCode)
	}

	if out != nil {
		if err := json.NewDecoder(resp.Body).Decode(out); err != nil {
			return resp.StatusCode, err
		}
	}
	return resp.StatusCode, nil
}

func (c *Client) GetMyself(ctx context.Context) (*Myself, error) {
	var me Myself
	status, err := c.doRequest(ctx, http.MethodGet, "/rest/api/3/myself", nil, &me)
	if err != nil && status == http.StatusNotFound {
		_, err = c.doRequest(ctx, http.MethodGet, "/rest/api/2/myself", nil, &me)
	}
	if err != nil {
		return nil, err
	}
	return &me, nil
}

func (c *Client) ListProjects(ctx context.Context) ([]Project, error) {
	var searchResp struct {
		Values []Project `json:"values"`
	}
	status, err := c.doRequest(ctx, http.MethodGet, "/rest/api/3/project/search?maxResults=50", nil, &searchResp)
	if err == nil {
		return searchResp.Values, nil
	}
	// Fallback for Jira Server/Data Center v2 endpoint
	if status == http.StatusNotFound || status == http.StatusMethodNotAllowed {
		var list []Project
		if _, err2 := c.doRequest(ctx, http.MethodGet, "/rest/api/2/project", nil, &list); err2 == nil {
			return list, nil
		}
	}
	return nil, err
}

type rawIssue struct {
	Key    string `json:"key"`
	Fields struct {
		Summary     string          `json:"summary"`
		Description json.RawMessage `json:"description"`
		DueDate     string          `json:"duedate"`
		Status      struct {
			Name           string `json:"name"`
			StatusCategory struct {
				Key string `json:"key"`
			} `json:"statusCategory"`
		} `json:"status"`
		Subtasks []struct {
			Key    string `json:"key"`
			Fields struct {
				Summary string `json:"summary"`
				Status  struct {
					Name           string `json:"name"`
					StatusCategory struct {
						Key string `json:"key"`
					} `json:"statusCategory"`
				} `json:"status"`
			} `json:"fields"`
		} `json:"subtasks"`
	} `json:"fields"`
}

func (c *Client) SearchIssues(ctx context.Context, jql string) ([]Issue, error) {
	fields := []string{"summary", "description", "status", "duedate", "subtasks"}

	var searchResp struct {
		Issues []rawIssue `json:"issues"`
	}

	// Jira Cloud new search/jql endpoint
	status, err := c.doRequest(ctx, http.MethodPost, "/rest/api/3/search/jql", map[string]any{
		"jql":        jql,
		"maxResults": 100,
		"fields":     fields,
	}, &searchResp)
	if err != nil && (status == http.StatusNotFound || status == http.StatusMethodNotAllowed || status == http.StatusBadRequest) {
		// Fallback to classic /rest/api/3/search then /rest/api/2/search
		status2, err2 := c.doRequest(ctx, http.MethodPost, "/rest/api/3/search", map[string]any{
			"jql":        jql,
			"maxResults": 100,
			"fields":     fields,
		}, &searchResp)
		if err2 != nil && status2 == http.StatusNotFound {
			_, err2 = c.doRequest(ctx, http.MethodPost, "/rest/api/2/search", map[string]any{
				"jql":        jql,
				"maxResults": 100,
				"fields":     fields,
			}, &searchResp)
		}
		err = err2
	}
	if err != nil {
		return nil, err
	}

	issues := make([]Issue, 0, len(searchResp.Issues))
	for _, raw := range searchResp.Issues {
		subs := make([]Subtask, 0, len(raw.Fields.Subtasks))
		for _, s := range raw.Fields.Subtasks {
			subs = append(subs, Subtask{
				Key:    s.Key,
				Title:  strings.TrimSpace(s.Fields.Summary),
				IsDone: MapStatus(s.Fields.Status.Name, s.Fields.Status.StatusCategory.Key) == "completed",
			})
		}
		issues = append(issues, Issue{
			Key:            raw.Key,
			Summary:        strings.TrimSpace(raw.Fields.Summary),
			Description:    ExtractDescription(raw.Fields.Description),
			StatusName:     raw.Fields.Status.Name,
			StatusCategory: raw.Fields.Status.StatusCategory.Key,
			DueDate:        strings.TrimSpace(raw.Fields.DueDate),
			BrowseURL:      c.siteURL + "/browse/" + raw.Key,
			Subtasks:       subs,
		})
	}
	return issues, nil
}

// MapStatus maps Jira status name and statusCategory key ("new", "indeterminate", "done") to TaskCore Kanban columns.
func MapStatus(statusName, statusCategory string) string {
	name := strings.ToLower(strings.TrimSpace(statusName))
	cat := strings.ToLower(strings.TrimSpace(statusCategory))

	if cat == "done" || strings.Contains(name, "done") || strings.Contains(name, "closed") || strings.Contains(name, "resolved") || strings.Contains(name, "complete") {
		return "completed"
	}
	if strings.Contains(name, "review") || strings.Contains(name, "qa") || strings.Contains(name, "test") || strings.Contains(name, "verify") {
		return "review"
	}
	if cat == "indeterminate" || strings.Contains(name, "progress") || strings.Contains(name, "doing") || strings.Contains(name, "active") {
		return "in_progress"
	}
	return "todo"
}

// ExtractDescription extracts readable plain text from either a Jira v2 string or Jira Cloud v3 ADF JSON document.
func ExtractDescription(raw json.RawMessage) string {
	trimmed := bytes.TrimSpace(raw)
	if len(trimmed) == 0 || string(trimmed) == "null" {
		return ""
	}
	if trimmed[0] == '"' {
		var s string
		if err := json.Unmarshal(trimmed, &s); err == nil {
			return strings.TrimSpace(s)
		}
		return ""
	}
	var node adfNode
	if err := json.Unmarshal(trimmed, &node); err != nil {
		return ""
	}
	var parts []string
	collectADFText(&node, &parts)
	return strings.TrimSpace(strings.Join(parts, "\n"))
}

type adfNode struct {
	Type    string    `json:"type"`
	Text    string    `json:"text"`
	Content []adfNode `json:"content"`
}

func collectADFText(n *adfNode, out *[]string) {
	if n == nil {
		return
	}
	if n.Type == "text" && n.Text != "" {
		*out = append(*out, n.Text)
		return
	}
	if n.Type == "paragraph" || n.Type == "heading" || n.Type == "listItem" {
		var inline []string
		for i := range n.Content {
			collectADFInline(&n.Content[i], &inline)
		}
		line := strings.TrimSpace(strings.Join(inline, ""))
		if line != "" {
			*out = append(*out, line)
		}
		return
	}
	for i := range n.Content {
		collectADFText(&n.Content[i], out)
	}
}

func collectADFInline(n *adfNode, out *[]string) {
	if n == nil {
		return
	}
	if n.Type == "text" {
		*out = append(*out, n.Text)
		return
	}
	if n.Type == "hardBreak" {
		*out = append(*out, " ")
		return
	}
	for i := range n.Content {
		collectADFInline(&n.Content[i], out)
	}
}
