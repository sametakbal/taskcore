import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Activity,
  Calendar,
  GanttChart,
  GitBranch,
  Info,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  RefreshCw,
  Ticket,
  Trash2,
  Users,
} from 'lucide-react'
import { api } from '../api/client'
import { BOARD_COLUMNS } from '../components/board/KanbanColumn'
import { KanbanBoard } from '../components/board/KanbanBoard'
import { TaskDetailDialog } from '../components/board/TaskDetailDialog'
import { ActivityDialog } from '../components/modals/ActivityDialog'
import { CreateProjectDialog } from '../components/modals/CreateProjectDialog'
import { CreateTaskDialog } from '../components/modals/CreateTaskDialog'
import { GitHubIntegrationDialog } from '../components/modals/GitHubIntegrationDialog'
import { InviteMemberDialog } from '../components/modals/InviteMemberDialog'
import { JiraIntegrationDialog } from '../components/modals/JiraIntegrationDialog'
import { AvatarStack } from '../components/ui/Avatar'
import type { Project, Task, TaskStatus, Workspace } from '../types/api'

interface WorkspacePageProps {
  workspace: Workspace | undefined
  searchQuery: string
}

type ViewMode = 'board' | 'list' | 'calendar' | 'timeline'

export function WorkspacePage({ workspace, searchQuery }: WorkspacePageProps) {
  const qc = useQueryClient()
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null)
  const [viewMode, setViewMode] = useState<ViewMode>('board')
  const [createProjectOpen, setCreateProjectOpen] = useState(false)
  const [editingProject, setEditingProject] = useState<Project | null>(null)
  const [createTaskStatus, setCreateTaskStatus] = useState<TaskStatus | null>(null)
  const [openTaskId, setOpenTaskId] = useState<string | null>(null)
  const [inviteOpen, setInviteOpen] = useState(false)
  const [activityOpen, setActivityOpen] = useState(false)
  const [githubOpen, setGithubOpen] = useState(false)
  const [jiraOpen, setJiraOpen] = useState(false)

  const workspaceId = workspace?.id ?? ''

  const { data: projects = [], isLoading: loadingProjects } = useQuery({
    queryKey: ['projects', workspaceId],
    queryFn: () => api.listProjects(workspaceId),
    enabled: Boolean(workspaceId),
  })

  const { data: members = [] } = useQuery({
    queryKey: ['members', workspaceId],
    queryFn: () => api.listMembers(workspaceId),
    enabled: Boolean(workspaceId),
  })

  useEffect(() => {
    if (projects.length > 0 && !projects.some((p) => p.id === selectedProjectId)) {
      setSelectedProjectId(projects[0].id)
    } else if (projects.length === 0) {
      setSelectedProjectId(null)
    }
  }, [projects, selectedProjectId])

  const activeProject = projects.find((p) => p.id === selectedProjectId) ?? projects[0]

  const { data: tasks = [], isLoading: loadingTasks } = useQuery({
    queryKey: ['tasks', activeProject?.id],
    queryFn: () => api.listTasks(activeProject!.id),
    enabled: Boolean(activeProject?.id),
  })

  const moveTaskMut = useMutation({
    mutationFn: ({
      taskId,
      status,
      position,
    }: {
      taskId: string
      status: TaskStatus
      position: number
    }) => api.moveTask(taskId, { status, position }),
    onMutate: async ({ taskId, status, position }) => {
      if (!activeProject) return
      await qc.cancelQueries({ queryKey: ['tasks', activeProject.id] })
      const previous = qc.getQueryData<Task[]>(['tasks', activeProject.id])
      qc.setQueryData<Task[]>(['tasks', activeProject.id], (old = []) =>
        old.map((t) => (t.id === taskId ? { ...t, status, position } : t)),
      )
      return { previous }
    },
    onError: (_err, _vars, ctx) => {
      if (activeProject && ctx?.previous) {
        qc.setQueryData(['tasks', activeProject.id], ctx.previous)
      }
    },
    onSettled: () => {
      if (!activeProject) return
      void qc.invalidateQueries({ queryKey: ['tasks', activeProject.id] })
      void qc.invalidateQueries({ queryKey: ['projects', workspaceId] })
      void qc.invalidateQueries({ queryKey: ['stats'] })
    },
  })

  const deleteProjectMut = useMutation({
    mutationFn: (projectId: string) => api.deleteProject(projectId),
    onSuccess: () => {
      setSelectedProjectId(null)
      void qc.invalidateQueries({ queryKey: ['projects', workspaceId] })
      void qc.invalidateQueries({ queryKey: ['stats'] })
    },
  })

  const quickSyncGitHubMut = useMutation({
    mutationFn: (projectId: string) => api.syncProjectGitHub(projectId),
    onSuccess: () => {
      if (activeProject) {
        void qc.invalidateQueries({ queryKey: ['tasks', activeProject.id] })
      }
      void qc.invalidateQueries({ queryKey: ['projects', workspaceId] })
      void qc.invalidateQueries({ queryKey: ['stats'] })
    },
  })

  const quickSyncJiraMut = useMutation({
    mutationFn: (projectId: string) => api.syncProjectJira(projectId),
    onSuccess: () => {
      if (activeProject) {
        void qc.invalidateQueries({ queryKey: ['tasks', activeProject.id] })
      }
      void qc.invalidateQueries({ queryKey: ['projects', workspaceId] })
      void qc.invalidateQueries({ queryKey: ['stats'] })
    },
  })

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return tasks
    return tasks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.assignees.some((a) => a.fullName.toLowerCase().includes(q)),
    )
  }, [tasks, searchQuery])

  if (!workspace) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center">
        <h2 className="text-lg font-semibold text-slate-900">No workspace selected</h2>
        <p className="mt-1 text-sm text-slate-500">
          Create or select a workspace from the sidebar to start organizing tasks.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {/* Project Header Row (matches Oripio - Design Tasks header in example-ui.webp) */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              {activeProject ? activeProject.title : workspace.name}
            </h2>
            <Info className="h-4 w-4 text-slate-400" />
            {projects.length > 1 && (
              <select
                aria-label="Switch project"
                value={activeProject?.id ?? ''}
                onChange={(e) => setSelectedProjectId(e.target.value)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            )}
          </div>
          <p className="mt-1 text-xs text-slate-500 sm:text-sm">
            {activeProject?.description ||
              'Manage projects by assigning owners, setting timelines, and tracking progress.'}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {activeProject && (activeProject.githubRepo || activeProject.githubProjectId) ? (
            <button
              type="button"
              onClick={() => quickSyncGitHubMut.mutate(activeProject.id)}
              disabled={quickSyncGitHubMut.isPending}
              title="Sync tasks with GitHub"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-zinc-800 disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${quickSyncGitHubMut.isPending ? 'animate-spin' : ''}`}
              />
              {activeProject.githubRepo
                ? `${activeProject.githubOwner}/${activeProject.githubRepo}`
                : activeProject.githubProjectTitle}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setGithubOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
          >
            <GitBranch className="h-3.5 w-3.5 text-slate-500" />
            GitHub
          </button>
          {activeProject && activeProject.jiraProjectKey ? (
            <button
              type="button"
              onClick={() => quickSyncJiraMut.mutate(activeProject.id)}
              disabled={quickSyncJiraMut.isPending}
              title="Sync tasks with Jira"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0052cc] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#0043a8] disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${quickSyncJiraMut.isPending ? 'animate-spin' : ''}`}
              />
              Jira: {activeProject.jiraProjectKey}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setJiraOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
          >
            <Ticket className="h-3.5 w-3.5 text-[#0052cc]" />
            Jira
          </button>
          <button
            type="button"
            onClick={() => setActivityOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
          >
            <Activity className="h-3.5 w-3.5 text-slate-500" />
            Activity
          </button>
          <button
            type="button"
            onClick={() => setInviteOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
          >
            <Users className="h-3.5 w-3.5 text-slate-500" />
            Member
          </button>
          {activeProject && (
            <>
              <button
                type="button"
                aria-label="Edit project"
                title="Edit project"
                onClick={() => {
                  setEditingProject(activeProject)
                  setCreateProjectOpen(true)
                }}
                className="rounded-xl border border-slate-200 bg-white p-1.5 text-slate-600 transition hover:bg-slate-50"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="Delete project"
                title="Delete project"
                onClick={() => {
                  if (window.confirm(`Delete project "${activeProject.title}" and all its tasks?`)) {
                    deleteProjectMut.mutate(activeProject.id)
                  }
                }}
                className="rounded-xl border border-slate-200 bg-white p-1.5 text-slate-500 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* View Tabs & Primary CTA Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 pb-3">
        <div className="flex items-center gap-1 sm:gap-2" role="tablist" aria-label="Project views">
          {(
            [
              { id: 'board', label: 'Board view', icon: LayoutGrid },
              { id: 'list', label: 'List view', icon: List },
              { id: 'calendar', label: 'Calendar view', icon: Calendar },
              { id: 'timeline', label: 'Timeline view', icon: GanttChart },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon
            const active = viewMode === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setViewMode(tab.id)}
                className={`relative inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                  active
                    ? 'text-slate-900 after:absolute after:right-2 after:-bottom-[13px] after:left-2 after:h-0.5 after:rounded-full after:bg-slate-900'
                    : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            )
          })}
        </div>

        <div className="flex items-center gap-2">
          {activeProject && (
            <button
              type="button"
              onClick={() => setCreateTaskStatus('todo')}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
            >
              <Plus className="h-3.5 w-3.5" />
              New Task
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setEditingProject(null)
              setCreateProjectOpen(true)
            }}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#1a84ff] px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#0f6fe6]"
          >
            <Plus className="h-3.5 w-3.5" />
            New Project
          </button>
        </div>
      </div>

      {/* Content Area */}
      {loadingProjects || loadingTasks ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-72 animate-pulse rounded-2xl bg-slate-100" />
          ))}
        </div>
      ) : !activeProject ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 py-16 text-center">
          <p className="text-sm font-medium text-slate-800">No projects in {workspace.name} yet</p>
          <p className="mt-1 text-xs text-slate-500">
            Create your first project to organize tasks on the Kanban board.
          </p>
          <button
            type="button"
            onClick={() => {
              setEditingProject(null)
              setCreateProjectOpen(true)
            }}
            className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#1a84ff] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0f6fe6]"
          >
            <Plus className="h-3.5 w-3.5" />
            New Project
          </button>
        </div>
      ) : viewMode === 'board' ? (
        <KanbanBoard
          tasks={filteredTasks}
          onMoveTask={(taskId, status, position) =>
            moveTaskMut.mutate({ taskId, status, position })
          }
          onAddNew={(status) => setCreateTaskStatus(status)}
          onOpenTask={(task) => setOpenTaskId(task.id)}
        />
      ) : viewMode === 'list' ? (
        <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50/80 text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Task</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Progress</th>
                <th className="px-4 py-3 font-semibold">Assignees</th>
                <th className="px-4 py-3 font-semibold">Due Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredTasks.map((t) => {
                const col = BOARD_COLUMNS.find((c) => c.id === t.status)
                return (
                  <tr
                    key={t.id}
                    onClick={() => setOpenTaskId(t.id)}
                    className="cursor-pointer transition hover:bg-slate-50"
                  >
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{t.title}</div>
                      {t.description && (
                        <div className="mt-0.5 line-clamp-1 text-slate-500">{t.description}</div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${col?.badgeClass ?? 'bg-slate-200'}`}
                      >
                        {col?.title ?? t.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 tabular-nums text-slate-600">
                      {t.subtaskCompleted}/{t.subtaskTotal}
                    </td>
                    <td className="px-4 py-3">
                      <AvatarStack users={t.assignees} max={3} />
                    </td>
                    <td className="px-4 py-3 tabular-nums text-slate-500">
                      {t.dueDate ?? '—'}
                    </td>
                  </tr>
                )
              })}
              {filteredTasks.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-slate-400">
                    No tasks match your filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 py-16 text-center">
          <p className="text-sm font-semibold text-slate-800">
            {viewMode === 'calendar' ? 'Calendar View' : 'Timeline View'} — Coming in Phase 2
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Switch back to Board view or List view to manage tasks right now.
          </p>
          <button
            type="button"
            onClick={() => setViewMode('board')}
            className="mt-4 rounded-full bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            Back to Board View
          </button>
        </div>
      )}

      {/* Modals */}
      <CreateProjectDialog
        open={createProjectOpen}
        workspaceId={workspace.id}
        editingProject={editingProject}
        onClose={() => {
          setCreateProjectOpen(false)
          setEditingProject(null)
        }}
        onSaved={(proj) => setSelectedProjectId(proj.id)}
      />

      {activeProject && (
        <>
          <CreateTaskDialog
            open={createTaskStatus !== null}
            projectId={activeProject.id}
            githubRepoLabel={
              activeProject.githubOwner && activeProject.githubRepo
                ? `${activeProject.githubOwner}/${activeProject.githubRepo}`
                : undefined
            }
            defaultStatus={createTaskStatus ?? 'todo'}
            members={members}
            onClose={() => setCreateTaskStatus(null)}
          />
          <TaskDetailDialog
            taskId={openTaskId}
            projectId={activeProject.id}
            members={members}
            onClose={() => setOpenTaskId(null)}
          />
        </>
      )}

      <GitHubIntegrationDialog
        open={githubOpen}
        workspace={workspace}
        activeProject={activeProject}
        onClose={() => setGithubOpen(false)}
        onImportedProject={(proj) => setSelectedProjectId(proj.id)}
      />

      <JiraIntegrationDialog
        open={jiraOpen}
        workspace={workspace}
        activeProject={activeProject}
        onClose={() => setJiraOpen(false)}
        onImportedProject={(proj) => setSelectedProjectId(proj.id)}
      />

      <InviteMemberDialog
        open={inviteOpen}
        workspaceId={workspace.id}
        workspaceName={workspace.name}
        onClose={() => setInviteOpen(false)}
      />

      <ActivityDialog
        open={activityOpen}
        workspaceId={workspace.id}
        workspaceName={workspace.name}
        onClose={() => setActivityOpen(false)}
      />
    </div>
  )
}
