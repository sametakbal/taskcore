import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  CheckCircle2,
  Download,
  ExternalLink,
  FolderGit2,
  GitBranch,
  KeyRound,
  Link2,
  RefreshCw,
  Unlink,
} from 'lucide-react'
import { api } from '../../api/client'
import type { Project, Workspace } from '../../types/api'
import { Dialog } from '../ui/Dialog'

interface GitHubIntegrationDialogProps {
  open: boolean
  workspace: Workspace
  activeProject: Project | undefined
  onClose: () => void
  onImportedProject: (project: Project) => void
}

export function GitHubIntegrationDialog({
  open,
  workspace,
  activeProject,
  onClose,
  onImportedProject,
}: GitHubIntegrationDialogProps) {
  const qc = useQueryClient()
  const [token, setToken] = useState('')
  const [sourceTab, setSourceTab] = useState<'repos' | 'projects'>('repos')
  const [syncMessage, setSyncMessage] = useState('')

  const { data: status, isLoading: loadingStatus } = useQuery({
    queryKey: ['github-status', workspace.id],
    queryFn: () => api.getGitHubStatus(workspace.id),
    enabled: open,
  })

  const { data: repos = [], isLoading: loadingRepos } = useQuery({
    queryKey: ['github-repos', workspace.id],
    queryFn: () => api.listGitHubRepos(workspace.id),
    enabled: open && Boolean(status?.connected) && sourceTab === 'repos',
  })

  const { data: ghProjectsData, isLoading: loadingProjects } = useQuery({
    queryKey: ['github-projects', workspace.id],
    queryFn: () => api.listGitHubProjects(workspace.id),
    enabled: open && Boolean(status?.connected) && sourceTab === 'projects',
  })

  const connectMut = useMutation({
    mutationFn: () => api.connectGitHub(workspace.id, token.trim()),
    onSuccess: () => {
      setToken('')
      setSyncMessage('GitHub account connected and encrypted safely.')
      void qc.invalidateQueries({ queryKey: ['github-status', workspace.id] })
      void qc.invalidateQueries({ queryKey: ['github-repos', workspace.id] })
    },
  })

  const disconnectMut = useMutation({
    mutationFn: () => api.disconnectGitHub(workspace.id),
    onSuccess: () => {
      setSyncMessage('')
      void qc.invalidateQueries({ queryKey: ['github-status', workspace.id] })
    },
  })

  const linkAndSyncMut = useMutation({
    mutationFn: async (params: {
      owner: string
      repo: string
      ghProjectId?: string
      ghProjectTitle?: string
    }) => {
      if (!activeProject) throw new Error('No active project selected')
      await api.linkProjectGitHub(activeProject.id, {
        owner: params.owner,
        repo: params.repo,
        projectId: params.ghProjectId ?? '',
        projectTitle: params.ghProjectTitle ?? '',
      })
      return api.syncProjectGitHub(activeProject.id)
    },
    onSuccess: (res) => {
      setSyncMessage(`Synced! ${res.imported} imported, ${res.updated} updated (${res.total} total).`)
      void qc.invalidateQueries({ queryKey: ['projects', workspace.id] })
      if (activeProject) {
        void qc.invalidateQueries({ queryKey: ['tasks', activeProject.id] })
      }
      void qc.invalidateQueries({ queryKey: ['stats'] })
    },
  })

  const importAsNewMut = useMutation({
    mutationFn: (params: {
      title: string
      description: string
      owner?: string
      repo?: string
      projectId?: string
      projectTitle?: string
    }) => api.importGitHubAsProject(workspace.id, params),
    onSuccess: (res) => {
      setSyncMessage(
        `Created "${res.project.title}" and imported ${res.sync.imported} tasks from GitHub!`,
      )
      void qc.invalidateQueries({ queryKey: ['projects', workspace.id] })
      void qc.invalidateQueries({ queryKey: ['stats'] })
      onImportedProject(res.project)
    },
  })

  const syncNowMut = useMutation({
    mutationFn: () => api.syncProjectGitHub(activeProject!.id),
    onSuccess: (res) => {
      setSyncMessage(`Synced! ${res.imported} imported, ${res.updated} updated.`)
      void qc.invalidateQueries({ queryKey: ['projects', workspace.id] })
      if (activeProject) {
        void qc.invalidateQueries({ queryKey: ['tasks', activeProject.id] })
      }
      void qc.invalidateQueries({ queryKey: ['stats'] })
    },
  })

  const handleConnect = (e: FormEvent) => {
    e.preventDefault()
    if (!token.trim()) return
    setSyncMessage('')
    connectMut.mutate()
  }

  const isLinked = Boolean(activeProject?.githubRepo || activeProject?.githubProjectId)
  const ghProjects = ghProjectsData?.projects ?? []

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="GitHub Integration"
      subtitle="Sync GitHub Repositories, Issues, and Projects v2 directly with your Kanban board"
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-5">
        {loadingStatus ? (
          <p className="py-8 text-center text-xs text-slate-400">Checking GitHub connection...</p>
        ) : !status?.connected ? (
          <form onSubmit={handleConnect} method="post" className="space-y-4">
            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/80 p-4 text-xs text-slate-600">
              <p className="font-semibold text-slate-900">Connect with a GitHub Personal Access Token</p>
              <p className="mt-1 leading-relaxed">
                Generate a token in GitHub Settings → Developer Settings with{' '}
                <code className="rounded bg-slate-200/80 px-1 py-0.5 text-[11px]">repo</code> (for
                issues & two-way close/reopen) and{' '}
                <code className="rounded bg-slate-200/80 px-1 py-0.5 text-[11px]">read:project</code>{' '}
                (for GitHub Projects v2). Your token is encrypted with AES-256-GCM at rest.
              </p>
            </div>

            <div>
              <label htmlFor="gh-pat" className="mb-1.5 block text-xs font-medium text-slate-700">
                Personal Access Token
              </label>
              <input
                id="gh-pat"
                name="github-pat"
                type="password"
                required
                autoFocus
                spellCheck={false}
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="ghp_... or github_pat_..."
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
              />
            </div>

            {connectMut.error && (
              <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">
                {connectMut.error.message}
              </p>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={connectMut.isPending}
                className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-60"
              >
                <KeyRound className="h-3.5 w-3.5" />
                {connectMut.isPending ? 'Verifying...' : 'Connect GitHub'}
              </button>
            </div>
          </form>
        ) : (
          <>
            {/* Connected Account Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200/80 bg-emerald-50/50 px-4 py-3">
              <div className="flex items-center gap-3">
                {status.avatarUrl ? (
                  <img
                    src={status.avatarUrl}
                    alt={status.login}
                    className="h-8 w-8 rounded-full ring-2 ring-white"
                  />
                ) : (
                  <GitBranch className="h-5 w-5 text-emerald-700" />
                )}
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    Connected as @{status.login}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Moving linked cards to Completed automatically closes their GitHub issue.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => disconnectMut.mutate()}
                disabled={disconnectMut.isPending}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-600 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
              >
                <Unlink className="h-3 w-3" />
                Disconnect
              </button>
            </div>

            {/* Active Project Link Banner */}
            {activeProject && isLinked && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
                <div className="text-xs">
                  <span className="text-slate-500">Current project linked to: </span>
                  <span className="font-semibold text-slate-900">
                    {activeProject.githubProjectTitle ||
                      `${activeProject.githubOwner}/${activeProject.githubRepo}`}
                  </span>
                  {activeProject.githubLastSyncedAt && (
                    <span className="ml-2 text-[11px] text-slate-400">
                      Last synced {new Date(activeProject.githubLastSyncedAt).toLocaleTimeString()}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => syncNowMut.mutate()}
                  disabled={syncNowMut.isPending}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1a84ff] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0f6fe6] disabled:opacity-60"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncNowMut.isPending ? 'animate-spin' : ''}`} />
                  Sync Now
                </button>
              </div>
            )}

            {syncMessage && (
              <p role="status" className="rounded-xl bg-blue-50 px-3.5 py-2 text-xs font-medium text-[#1a84ff]">
                {syncMessage}
              </p>
            )}
            {(linkAndSyncMut.error || importAsNewMut.error || syncNowMut.error) && (
              <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2 text-xs text-red-700">
                {(linkAndSyncMut.error || importAsNewMut.error || syncNowMut.error)?.message}
              </p>
            )}

            {/* Source Switcher: Repositories vs Projects v2 */}
            <div>
              <div className="mb-3 flex items-center gap-2 border-b border-slate-100 pb-2">
                <button
                  type="button"
                  onClick={() => setSourceTab('repos')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    sourceTab === 'repos'
                      ? 'bg-zinc-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  Repositories (Issues)
                </button>
                <button
                  type="button"
                  onClick={() => setSourceTab('projects')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    sourceTab === 'projects'
                      ? 'bg-zinc-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  GitHub Projects v2
                </button>
              </div>

              {sourceTab === 'repos' ? (
                loadingRepos ? (
                  <p className="py-8 text-center text-xs text-slate-400">Loading repositories...</p>
                ) : (
                  <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto rounded-2xl border border-slate-200">
                    {repos.map((repo) => (
                      <li
                        key={repo.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50/70"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <FolderGit2 className="h-4 w-4 shrink-0 text-slate-400" />
                            <a
                              href={repo.htmlUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 truncate text-xs font-semibold text-slate-900 hover:text-[#1a84ff]"
                            >
                              {repo.fullName}
                              <ExternalLink className="h-3 w-3 text-slate-400" />
                            </a>
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500">
                              {repo.openIssuesCount} open
                            </span>
                          </div>
                          {repo.description && (
                            <p className="mt-0.5 line-clamp-1 text-[11px] text-slate-500">
                              {repo.description}
                            </p>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {activeProject && (
                            <button
                              type="button"
                              disabled={linkAndSyncMut.isPending}
                              onClick={() =>
                                linkAndSyncMut.mutate({ owner: repo.owner, repo: repo.name })
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                            >
                              <Link2 className="h-3 w-3" />
                              Link & Sync
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={importAsNewMut.isPending}
                            onClick={() =>
                              importAsNewMut.mutate({
                                title: repo.name,
                                description: repo.description || `Synced from GitHub ${repo.fullName}`,
                                owner: repo.owner,
                                repo: repo.name,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-[#1a84ff] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#0f6fe6]"
                          >
                            <Download className="h-3 w-3" />
                            Import Project
                          </button>
                        </div>
                      </li>
                    ))}
                    {repos.length === 0 && (
                      <li className="py-8 text-center text-xs text-slate-400">
                        No repositories found for this token.
                      </li>
                    )}
                  </ul>
                )
              ) : loadingProjects ? (
                <p className="py-8 text-center text-xs text-slate-400">Loading GitHub Projects v2...</p>
              ) : (
                <div className="space-y-2">
                  {ghProjectsData?.warning && (
                    <p className="rounded-xl bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
                      Note: Add <code>read:project</code> scope to your PAT to list Projects v2 ({ghProjectsData.warning}).
                    </p>
                  )}
                  <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto rounded-2xl border border-slate-200">
                    {ghProjects.map((proj) => (
                      <li
                        key={proj.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50/70"
                      >
                        <div className="min-w-0 flex-1">
                          <a
                            href={proj.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-slate-900 hover:text-[#1a84ff]"
                          >
                            #{proj.number} {proj.title}
                            <ExternalLink className="h-3 w-3 text-slate-400" />
                          </a>
                          {proj.shortDescription && (
                            <p className="mt-0.5 line-clamp-1 text-[11px] text-slate-500">
                              {proj.shortDescription}
                            </p>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {activeProject && (
                            <button
                              type="button"
                              disabled={linkAndSyncMut.isPending}
                              onClick={() =>
                                linkAndSyncMut.mutate({
                                  owner: activeProject.githubOwner,
                                  repo: activeProject.githubRepo,
                                  ghProjectId: proj.id,
                                  ghProjectTitle: proj.title,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                            >
                              <Link2 className="h-3 w-3" />
                              Link & Sync
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={importAsNewMut.isPending}
                            onClick={() =>
                              importAsNewMut.mutate({
                                title: proj.title,
                                description: proj.shortDescription || `Synced from GitHub Project #${proj.number}`,
                                projectId: proj.id,
                                projectTitle: proj.title,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-[#1a84ff] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#0f6fe6]"
                          >
                            <Download className="h-3 w-3" />
                            Import Project
                          </button>
                        </div>
                      </li>
                    ))}
                    {ghProjects.length === 0 && (
                      <li className="py-8 text-center text-xs text-slate-400">
                        No GitHub Projects v2 found for this account.
                      </li>
                    )}
                  </ul>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </Dialog>
  )
}
