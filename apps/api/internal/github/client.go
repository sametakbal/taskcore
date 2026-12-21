package github

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"regexp"
	"strings"
	"time"
)

const (
	defaultAPIBase = "https://api.github.com"
	apiVersion     = "2022-11-28"
)

type Client struct {
	httpClient *http.Client
	baseURL    string
	token      string
}

func NewClient(token string) *Client {
	return &Client{
		httpClient: &http.Client{Timeout: 20 * time.Second},
		baseURL:    defaultAPIBase,
		token:      token,
	}
}

type Viewer struct {
	Login     string `json:"login"`
	Name      string `json:"name"`
	AvatarURL string `json:"avatar_url"`
}

type Repo struct {
	ID              int64  `json:"id"`
	Name            string `json:"name"`
	FullName        string `json:"full_name"`
	Description     string `json:"description"`
	Private         bool   `json:"private"`
	HTMLURL         string `json:"html_url"`
	OpenIssuesCount int    `json:"open_issues_count"`
	Owner           struct {
		Login string `json:"login"`
	} `json:"owner"`
}

type Issue struct {
	Number      int    `json:"number"`
	NodeID      string `json:"node_id"`
	Title       string `json:"title"`
	Body        string `json:"body"`
	State       string `json:"state"`
	HTMLURL     string `json:"html_url"`
	PullRequest *struct {
		URL string `json:"url"`
	} `json:"pull_request,omitempty"`
	Labels []struct {
		Name string `json:"name"`
	} `json:"labels"`
}

type ProjectV2 struct {
	ID               string `json:"id"`
	Title            string `json:"title"`
	Number           int    `json:"number"`
	URL              string `json:"url"`
	ShortDescription string `json:"shortDescription"`
	Closed           bool   `json:"closed"`
}

type ProjectV2Item struct {
	ID         string
	StatusName string
	Title      string
	Body       string
	Number     int
	URL        string
	NodeID     string
	State      string
	Labels     []string
}

func (c *Client) doREST(ctx context.Context, method, path string, body any, out any) error {
	var bodyReader io.Reader
	if body != nil {
		b, err := json.Marshal(body)
		if err != nil {
			return err
		}
		bodyReader = bytes.NewReader(b)
	}

	req, err := http.NewRequestWithContext(ctx, method, c.baseURL+path, bodyReader)
	if err != nil {
		return err
	}
	req.Header.Set("Authorization", "Bearer "+c.token)
	req.Header.Set("Accept", "application/vnd.github+json")
	req.Header.Set("X-GitHub-Api-Version", apiVersion)
	req.Header.Set("User-Agent", "TaskCore-v2")
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()

	if resp.StatusCode >= 400 {
		raw, _ := io.ReadAll(io.LimitReader(resp.Body, 4096))
		var ghErr struct {
			Message string `json:"message"`
		}
		_ = json.Unmarshal(raw, &ghErr)
		if ghErr.Message != "" {
			return fmt.Errorf("github API (%d): %s", resp.StatusCode, ghErr.Message)
		}
		return fmt.Errorf("github API returned HTTP %d", resp.StatusCode)
	}

	if out != nil {
		return json.NewDecoder(resp.Body).Decode(out)
	}
	return nil
}

func (c *Client) doGraphQL(ctx context.Context, query string, variables map[string]any, out any) error {
	payload := map[string]any{
		"query":     query,
		"variables": variables,
	}
	var wrapper struct {
		Data   json.RawMessage `json:"data"`
		Errors []struct {
			Message string `json:"message"`
		} `json:"errors"`
	}
	if err := c.doREST(ctx, http.MethodPost, "/graphql", payload, &wrapper); err != nil {
		return err
	}
	if len(wrapper.Errors) > 0 {
		return fmt.Errorf("github GraphQL: %s", wrapper.Errors[0].Message)
	}
	if out != nil {
		return json.Unmarshal(wrapper.Data, out)
	}
	return nil
}

func (c *Client) GetViewer(ctx context.Context) (*Viewer, error) {
	var v Viewer
	if err := c.doREST(ctx, http.MethodGet, "/user", nil, &v); err != nil {
		return nil, err
	}
	return &v, nil
}

func (c *Client) ListRepos(ctx context.Context) ([]Repo, error) {
	var repos []Repo
	if err := c.doREST(ctx, http.MethodGet, "/user/repos?sort=updated&per_page=50&affiliation=owner,collaborator,organization_member", nil, &repos); err != nil {
		return nil, err
	}
	return repos, nil
}

func (c *Client) ListIssues(ctx context.Context, owner, repo string) ([]Issue, error) {
	var all []Issue
	path := fmt.Sprintf("/repos/%s/%s/issues?state=all&per_page=100", owner, repo)
	if err := c.doREST(ctx, http.MethodGet, path, nil, &all); err != nil {
		return nil, err
	}
	// Filter out pull requests (GitHub issues endpoint returns PRs too)
	issues := make([]Issue, 0, len(all))
	for _, item := range all {
		if item.PullRequest == nil {
			issues = append(issues, item)
		}
	}
	return issues, nil
}

func (c *Client) CreateIssue(ctx context.Context, owner, repo, title, body string) (*Issue, error) {
	path := fmt.Sprintf("/repos/%s/%s/issues", owner, repo)
	var created Issue
	err := c.doREST(ctx, http.MethodPost, path, map[string]any{
		"title": title,
		"body":  body,
	}, &created)
	if err != nil {
		return nil, err
	}
	return &created, nil
}

func (c *Client) UpdateIssueState(ctx context.Context, owner, repo string, number int, state string) error {
	path := fmt.Sprintf("/repos/%s/%s/issues/%d", owner, repo, number)
	return c.doREST(ctx, http.MethodPatch, path, map[string]any{
		"state": state,
	}, nil)
}

func (c *Client) ListProjectsV2(ctx context.Context) ([]ProjectV2, error) {
	const q = `query {
		viewer {
			projectsV2(first: 30, orderBy: {field: UPDATED_AT, direction: DESC}) {
				nodes {
					id
					title
					number
					url
					shortDescription
					closed
				}
			}
		}
	}`
	var data struct {
		Viewer struct {
			ProjectsV2 struct {
				Nodes []ProjectV2 `json:"nodes"`
			} `json:"projectsV2"`
		} `json:"viewer"`
	}
	if err := c.doGraphQL(ctx, q, nil, &data); err != nil {
		return nil, err
	}
	return data.Viewer.ProjectsV2.Nodes, nil
}

func (c *Client) ListProjectV2Items(ctx context.Context, projectNodeID string) ([]ProjectV2Item, error) {
	const q = `query($projectId: ID!) {
		node(id: $projectId) {
			... on ProjectV2 {
				items(first: 100) {
					nodes {
						id
						fieldValueByName(name: "Status") {
							... on ProjectV2ItemFieldSingleSelectValue {
								name
							}
						}
						content {
							... on Issue {
								id
								number
								title
								body
								url
								state
								labels(first: 10) {
									nodes { name }
								}
							}
							... on DraftIssue {
								id
								title
								body
							}
						}
					}
				}
			}
		}
	}`
	var data struct {
		Node struct {
			Items struct {
				Nodes []struct {
					ID               string `json:"id"`
					FieldValueByName *struct {
						Name string `json:"name"`
					} `json:"fieldValueByName"`
					Content struct {
						ID     string `json:"id"`
						Number int    `json:"number"`
						Title  string `json:"title"`
						Body   string `json:"body"`
						URL    string `json:"url"`
						State  string `json:"state"`
						Labels struct {
							Nodes []struct {
								Name string `json:"name"`
							} `json:"nodes"`
						} `json:"labels"`
					} `json:"content"`
				} `json:"nodes"`
			} `json:"items"`
		} `json:"node"`
	}
	if err := c.doGraphQL(ctx, q, map[string]any{"projectId": projectNodeID}, &data); err != nil {
		return nil, err
	}

	items := make([]ProjectV2Item, 0, len(data.Node.Items.Nodes))
	for _, n := range data.Node.Items.Nodes {
		if strings.TrimSpace(n.Content.Title) == "" {
			continue
		}
		statusName := ""
		if n.FieldValueByName != nil {
			statusName = n.FieldValueByName.Name
		}
		labels := make([]string, 0, len(n.Content.Labels.Nodes))
		for _, l := range n.Content.Labels.Nodes {
			labels = append(labels, l.Name)
		}
		items = append(items, ProjectV2Item{
			ID:         n.ID,
			StatusName: statusName,
			Title:      n.Content.Title,
			Body:       n.Content.Body,
			Number:     n.Content.Number,
			URL:        n.Content.URL,
			NodeID:     n.Content.ID,
			State:      strings.ToLower(n.Content.State),
			Labels:     labels,
		})
	}
	return items, nil
}

// MapStatus maps a GitHub Project status name, issue state, and labels to a TaskCore Kanban column.
func MapStatus(projectStatus, issueState string, labels []string) string {
	ps := strings.ToLower(strings.TrimSpace(projectStatus))
	if ps != "" {
		switch {
		case strings.Contains(ps, "done") || strings.Contains(ps, "complete") || strings.Contains(ps, "closed"):
			return "completed"
		case strings.Contains(ps, "review") || strings.Contains(ps, "qa") || strings.Contains(ps, "test"):
			return "review"
		case strings.Contains(ps, "progress") || strings.Contains(ps, "doing") || strings.Contains(ps, "active"):
			return "in_progress"
		case strings.Contains(ps, "todo") || strings.Contains(ps, "to do") || strings.Contains(ps, "backlog"):
			return "todo"
		}
	}

	if strings.EqualFold(issueState, "closed") {
		return "completed"
	}

	for _, l := range labels {
		ll := strings.ToLower(l)
		if strings.Contains(ll, "review") || strings.Contains(ll, "qa") || strings.Contains(ll, "test") {
			return "review"
		}
		if strings.Contains(ll, "progress") || strings.Contains(ll, "wip") || strings.Contains(ll, "doing") {
			return "in_progress"
		}
	}
	return "todo"
}

type ParsedSubtask struct {
	Title       string
	IsCompleted bool
}

var checklistRe = regexp.MustCompile(`(?m)^\s*[-*]\s+\[([ xX])\]\s+(.+)$`)

// ExtractChecklist parses GitHub-flavored Markdown task lists (`- [ ] ...` / `- [x] ...`).
func ExtractChecklist(markdown string) []ParsedSubtask {
	matches := checklistRe.FindAllStringSubmatch(markdown, 25)
	out := make([]ParsedSubtask, 0, len(matches))
	for _, m := range matches {
		title := strings.TrimSpace(m[2])
		if title == "" {
			continue
		}
		out = append(out, ParsedSubtask{
			Title:       title,
			IsCompleted: m[1] == "x" || m[1] == "X",
		})
	}
	return out
}
