import type {
  ActivityLog,
  GitHubProjectV2,
  GitHubRepo,
  GitHubStatus,
  GitHubSyncResult,
  Invitation,
  JiraProject,
  JiraStatus,
  MyTask,
  Project,
  StatsResponse,
  Subtask,
  Task,
  TaskComment,
  TaskDetail,
  TaskStatus,
  User,
  Workspace,
  WorkspaceMember,
} from '../types/api'

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  })

  if (!res.ok) {
    let message = `Request failed (${res.status})`
    try {
      const data = (await res.json()) as { error?: string }
      if (data.error) message = data.error
    } catch {
      // ignore non-JSON error body
    }
    throw new ApiError(res.status, message)
  }

  return (await res.json()) as T
}

export const api = {
  // Auth & Account
  me: () => request<User>('/api/auth/me'),
  login: (body: { identifier: string; password: string }) =>
    request<User>('/api/auth/login', { method: 'POST', body: JSON.stringify(body) }),
  register: (body: { fullName: string; username?: string; email: string; password: string }) =>
    request<User>('/api/auth/register', { method: 'POST', body: JSON.stringify(body) }),
  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  updateProfile: (body: { fullName: string; username: string; about: string }) =>
    request<User>('/api/account/profile', { method: 'PATCH', body: JSON.stringify(body) }),
  changePassword: (body: { currentPassword: string; newPassword: string }) =>
    request<{ ok: boolean }>('/api/account/password', { method: 'POST', body: JSON.stringify(body) }),
  searchUsers: (q: string) => request<User[]>(`/api/users/search?q=${encodeURIComponent(q)}`),

  // Workspaces & Members
  listWorkspaces: () => request<Workspace[]>('/api/workspaces'),
  createWorkspace: (body: { name: string; icon?: string; color?: string; isPrivate?: boolean }) =>
    request<Workspace>('/api/workspaces', { method: 'POST', body: JSON.stringify(body) }),
  deleteWorkspace: (workspaceId: string) =>
    request<{ ok: boolean }>(`/api/workspaces/${workspaceId}`, { method: 'DELETE' }),
  listMembers: (workspaceId: string) =>
    request<WorkspaceMember[]>(`/api/workspaces/${workspaceId}/members`),
  inviteMember: (workspaceId: string, body: { identifier: string; role?: string }) =>
    request<{ ok: boolean; userId: string; name: string }>(
      `/api/workspaces/${workspaceId}/members`,
      { method: 'POST', body: JSON.stringify(body) },
    ),
  removeMember: (workspaceId: string, userId: string) =>
    request<{ ok: boolean }>(`/api/workspaces/${workspaceId}/members/${userId}`, {
      method: 'DELETE',
    }),
  listActivity: (workspaceId: string) =>
    request<ActivityLog[]>(`/api/workspaces/${workspaceId}/activity`),

  // Invitations
  listInvitations: () => request<Invitation[]>('/api/invitations'),
  acceptInvitation: (workspaceId: string) =>
    request<{ ok: boolean }>(`/api/invitations/${workspaceId}/accept`, { method: 'POST' }),
  declineInvitation: (workspaceId: string) =>
    request<{ ok: boolean }>(`/api/invitations/${workspaceId}/decline`, { method: 'POST' }),

  // Projects
  listProjects: (workspaceId: string) =>
    request<Project[]>(`/api/workspaces/${workspaceId}/projects`),
  createProject: (
    workspaceId: string,
    body: { title: string; description: string; goalDate?: string | null },
  ) =>
    request<Project>(`/api/workspaces/${workspaceId}/projects`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateProject: (
    projectId: string,
    body: { title: string; description: string; goalDate?: string | null },
  ) =>
    request<Project>(`/api/projects/${projectId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  deleteProject: (projectId: string) =>
    request<{ ok: boolean }>(`/api/projects/${projectId}`, { method: 'DELETE' }),

  // Tasks, Subtasks & Comments
  listTasks: (projectId: string) => request<Task[]>(`/api/projects/${projectId}/tasks`),
  listMyTasks: () => request<MyTask[]>('/api/tasks/mine'),
  getTaskDetail: (taskId: string) => request<TaskDetail>(`/api/tasks/${taskId}`),
  createTask: (
    projectId: string,
    body: {
      title: string
      description?: string
      status?: TaskStatus
      dueDate?: string | null
      assigneeIds?: string[]
      subtasks?: string[]
      createGitHubIssue?: boolean
    },
  ) =>
    request<TaskDetail>(`/api/projects/${projectId}/tasks`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateTask: (
    taskId: string,
    body: {
      title: string
      description: string
      status: TaskStatus
      dueDate?: string | null
      assigneeIds?: string[]
    },
  ) =>
    request<TaskDetail>(`/api/tasks/${taskId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  moveTask: (taskId: string, body: { status: TaskStatus; position: number }) =>
    request<TaskDetail>(`/api/tasks/${taskId}/move`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  deleteTask: (taskId: string) =>
    request<{ ok: boolean }>(`/api/tasks/${taskId}`, { method: 'DELETE' }),
  createSubtask: (taskId: string, title: string) =>
    request<Subtask>(`/api/tasks/${taskId}/subtasks`, {
      method: 'POST',
      body: JSON.stringify({ title }),
    }),
  toggleSubtask: (subtaskId: string) =>
    request<Subtask>(`/api/subtasks/${subtaskId}/toggle`, { method: 'PATCH' }),
  deleteSubtask: (subtaskId: string) =>
    request<{ ok: boolean }>(`/api/subtasks/${subtaskId}`, { method: 'DELETE' }),
  createComment: (taskId: string, body: string) =>
    request<TaskComment>(`/api/tasks/${taskId}/comments`, {
      method: 'POST',
      body: JSON.stringify({ body }),
    }),

  // Statistics
  getStats: () => request<StatsResponse>('/api/stats'),

  // GitHub Integration
  getGitHubStatus: (workspaceId: string) =>
    request<GitHubStatus>(`/api/workspaces/${workspaceId}/github`),
  connectGitHub: (workspaceId: string, token: string) =>
    request<GitHubStatus>(`/api/workspaces/${workspaceId}/github`, {
      method: 'PUT',
      body: JSON.stringify({ token }),
    }),
  disconnectGitHub: (workspaceId: string) =>
    request<{ ok: boolean }>(`/api/workspaces/${workspaceId}/github`, { method: 'DELETE' }),
  listGitHubRepos: (workspaceId: string) =>
    request<GitHubRepo[]>(`/api/workspaces/${workspaceId}/github/repos`),
  listGitHubProjects: (workspaceId: string) =>
    request<{ projects: GitHubProjectV2[]; warning?: string }>(
      `/api/workspaces/${workspaceId}/github/projects`,
    ),
  linkProjectGitHub: (
    projectId: string,
    body: { owner: string; repo: string; projectId?: string; projectTitle?: string },
  ) =>
    request<Project>(`/api/projects/${projectId}/github/link`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  syncProjectGitHub: (projectId: string) =>
    request<GitHubSyncResult>(`/api/projects/${projectId}/github/sync`, { method: 'POST' }),
  importGitHubAsProject: (
    workspaceId: string,
    body: {
      title?: string
      description?: string
      owner?: string
      repo?: string
      projectId?: string
      projectTitle?: string
    },
  ) =>
    request<{ project: Project; sync: GitHubSyncResult }>(
      `/api/workspaces/${workspaceId}/github/import-project`,
      { method: 'POST', body: JSON.stringify(body) },
    ),

  // Jira Integration
  getJiraStatus: (workspaceId: string) =>
    request<JiraStatus>(`/api/workspaces/${workspaceId}/jira`),
  connectJira: (workspaceId: string, body: { siteUrl: string; email: string; token: string }) =>
    request<JiraStatus>(`/api/workspaces/${workspaceId}/jira`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  disconnectJira: (workspaceId: string) =>
    request<{ ok: boolean }>(`/api/workspaces/${workspaceId}/jira`, { method: 'DELETE' }),
  listJiraProjects: (workspaceId: string) =>
    request<JiraProject[]>(`/api/workspaces/${workspaceId}/jira/projects`),
  linkProjectJira: (projectId: string, body: { projectKey: string; projectName?: string }) =>
    request<Project>(`/api/projects/${projectId}/jira/link`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  syncProjectJira: (projectId: string, jql?: string) =>
    request<GitHubSyncResult>(`/api/projects/${projectId}/jira/sync`, {
      method: 'POST',
      body: JSON.stringify(jql ? { jql } : {}),
    }),
  importJiraAsProject: (
    workspaceId: string,
    body: {
      title?: string
      description?: string
      projectKey?: string
      projectName?: string
      jql?: string
    },
  ) =>
    request<{ project: Project; sync: GitHubSyncResult }>(
      `/api/workspaces/${workspaceId}/jira/import-project`,
      { method: 'POST', body: JSON.stringify(body) },
    ),
}
