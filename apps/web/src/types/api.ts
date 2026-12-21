export type TaskStatus = 'todo' | 'in_progress' | 'review' | 'completed'

export interface User {
  id: string
  fullName: string
  username: string
  email: string
  about: string
  avatarColor: string
  createdAt: string
}

export interface Workspace {
  id: string
  name: string
  slug: string
  icon: string
  color: string
  isPrivate: boolean
  ownerId: string
  memberRole: 'owner' | 'admin' | 'member'
  memberCount: number
  createdAt: string
}

export interface WorkspaceMember {
  id: string
  fullName: string
  username: string
  email: string
  about: string
  avatarColor: string
  role: 'owner' | 'admin' | 'member'
  status: 'pending' | 'accepted'
  joinedAt: string
}

export interface Invitation {
  workspaceId: string
  workspaceName: string
  workspaceColor: string
  role: string
  invitedByName: string
  invitedAt: string
}

export interface Project {
  id: string
  workspaceId: string
  title: string
  description: string
  goalDate: string | null
  githubOwner: string
  githubRepo: string
  githubProjectId: string
  githubProjectTitle: string
  githubLastSyncedAt: string | null
  jiraProjectKey: string
  jiraProjectName: string
  jiraLastSyncedAt: string | null
  totalTasks: number
  completedTasks: number
  createdBy: string
  createdAt: string
  updatedAt: string
}

export interface Assignee {
  id: string
  fullName: string
  username: string
  avatarColor: string
}

export interface Subtask {
  id: string
  taskId: string
  title: string
  isCompleted: boolean
  position: number
}

export interface TaskComment {
  id: string
  taskId: string
  body: string
  userId: string
  fullName: string
  username: string
  avatarColor: string
  createdAt: string
}

export interface Task {
  id: string
  projectId: string
  title: string
  description: string
  status: TaskStatus
  position: number
  dueDate: string | null
  startedAt: string | null
  completedAt: string | null
  githubIssueNumber: number | null
  githubIssueUrl: string
  jiraIssueKey: string | null
  jiraIssueUrl: string
  subtaskTotal: number
  subtaskCompleted: number
  commentCount: number
  assignees: Assignee[]
  createdAt: string
  updatedAt: string
}

export interface TaskDetail extends Task {
  subtasks: Subtask[]
  comments: TaskComment[]
}

export interface MyTask {
  id: string
  projectId: string
  projectTitle: string
  workspaceId: string
  workspaceName: string
  title: string
  description: string
  status: TaskStatus
  dueDate: string | null
  subtaskTotal: number
  subtaskCompleted: number
}

export interface ActivityLog {
  id: string
  workspaceId: string
  projectId: string | null
  action: string
  entityTitle: string
  actorId: string
  actorName: string
  actorAvatarColor: string
  createdAt: string
}

export interface ProjectProgressStat {
  id: string
  workspaceId: string
  workspaceName: string
  workspaceColor: string
  title: string
  description: string
  goalDate: string | null
  totalTasks: number
  completedTasks: number
  inProgressTasks: number
  reviewTasks: number
  todoTasks: number
  percentage: number
}

export interface StatsResponse {
  projects: ProjectProgressStat[]
  weekly: { day: string; count: number }[]
  summary: {
    totalProjects: number
    totalTasks: number
    completedTasks: number
    inProgress: number
  }
}

export interface GitHubStatus {
  connected: boolean
  login?: string
  avatarUrl?: string
  updatedAt?: string
}

export interface GitHubRepo {
  id: number
  owner: string
  name: string
  fullName: string
  description: string
  private: boolean
  htmlUrl: string
  openIssuesCount: number
}

export interface GitHubProjectV2 {
  id: string
  title: string
  number: number
  url: string
  shortDescription: string
  closed: boolean
}

export interface GitHubSyncResult {
  imported: number
  updated: number
  total: number
}

export interface JiraStatus {
  connected: boolean
  siteUrl?: string
  email?: string
  accountName?: string
  avatarUrl?: string
  updatedAt?: string
}

export interface JiraProject {
  id: string
  key: string
  name: string
  projectTypeKey: string
  avatarUrl: string
}
