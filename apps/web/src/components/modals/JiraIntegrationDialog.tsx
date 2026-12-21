import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  CheckCircle2,
  Download,
  KeyRound,
  Link2,
  RefreshCw,
  Ticket,
  Unlink,
} from 'lucide-react'
import { api } from '../../api/client'
import type { Project, Workspace } from '../../types/api'
import { Dialog } from '../ui/Dialog'

interface JiraIntegrationDialogProps {
  open: boolean
  workspace: Workspace
  activeProject: Project | undefined
  onClose: () => void
  onImportedProject: (project: Project) => void
}

export function JiraIntegrationDialog({
  open,
  workspace,
  activeProject,
  onClose,
  onImportedProject,
}: JiraIntegrationDialogProps) {
  const qc = useQueryClient()
  const [siteUrl, setSiteUrl] = useState('')
  const [email, setEmail] = useState('')
  const [token, setToken] = useState('')
  const [customJql, setCustomJql] = useState('')
  const [syncMessage, setSyncMessage] = useState('')

  const { data: status, isLoading: loadingStatus } = useQuery({
    queryKey: ['jira-status', workspace.id],
    queryFn: () => api.getJiraStatus(workspace.id),
    enabled: open,
  })

  const { data: jiraProjects = [], isLoading: loadingProjects } = useQuery({
    queryKey: ['jira-projects', workspace.id],
    queryFn: () => api.listJiraProjects(workspace.id),
    enabled: open && Boolean(status?.connected),
  })

  const connectMut = useMutation({
    mutationFn: () =>
      api.connectJira(workspace.id, {
        siteUrl: siteUrl.trim(),
        email: email.trim(),
        token: token.trim(),
      }),
    onSuccess: () => {
      setToken('')
      setSyncMessage('Jira connected and API token encrypted safely.')
      void qc.invalidateQueries({ queryKey: ['jira-status', workspace.id] })
      void qc.invalidateQueries({ queryKey: ['jira-projects', workspace.id] })
    },
  })

  const disconnectMut = useMutation({
    mutationFn: () => api.disconnectJira(workspace.id),
    onSuccess: () => {
      setSyncMessage('')
      void qc.invalidateQueries({ queryKey: ['jira-status', workspace.id] })
    },
  })

  const linkAndSyncMut = useMutation({
    mutationFn: async (params: { projectKey: string; projectName: string }) => {
      if (!activeProject) throw new Error('No active project selected')
      await api.linkProjectJira(activeProject.id, params)
      return api.syncProjectJira(activeProject.id, customJql.trim() || undefined)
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
    mutationFn: (params: { projectKey?: string; projectName?: string; title?: string; jql?: string }) =>
      api.importJiraAsProject(workspace.id, {
        title: params.title ?? params.projectName ?? params.projectKey,
        description: params.projectKey
          ? `Imported from Jira project ${params.projectKey}`
          : 'Imported from Jira JQL query',
        projectKey: params.projectKey,
        projectName: params.projectName,
        jql: params.jql,
      }),
    onSuccess: (res) => {
      setSyncMessage(
        `Created "${res.project.title}" and imported ${res.sync.imported} Jira issues!`,
      )
      void qc.invalidateQueries({ queryKey: ['projects', workspace.id] })
      void qc.invalidateQueries({ queryKey: ['stats'] })
      onImportedProject(res.project)
    },
  })

  const syncNowMut = useMutation({
    mutationFn: () => api.syncProjectJira(activeProject!.id, customJql.trim() || undefined),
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
    if (!siteUrl.trim() || !token.trim()) return
    setSyncMessage('')
    connectMut.mutate()
  }

  const isLinked = Boolean(activeProject?.jiraProjectKey)

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Jira Integration"
      subtitle="Connect your Jira Cloud or Data Center token to import issues, statuses, due dates, and subtasks"
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-5">
        {loadingStatus ? (
          <p className="py-8 text-center text-xs text-slate-400">Checking Jira connection...</p>
        ) : !status?.connected ? (
          <form onSubmit={handleConnect} method="post" className="space-y-4">
            <div className="rounded-2xl border border-blue-200/70 bg-blue-50/60 p-4 text-xs text-slate-700">
              <p className="font-semibold text-slate-900">Connect with a Jira API Token</p>
              <p className="mt-1 leading-relaxed">
                For <strong>Jira Cloud</strong>, create an API token in Atlassian Account Settings →
                Security → API tokens and provide your site URL + email. For{' '}
                <strong>Jira Server / Data Center</strong> Personal Access Tokens, leave Email empty.
                Tokens are encrypted with AES-256-GCM at rest.
              </p>
            </div>

            <div>
              <label htmlFor="jira-site" className="mb-1.5 block text-xs font-medium text-slate-700">
                Jira Site URL <span aria-hidden="true" className="text-red-500">*</span>
              </label>
              <input
                id="jira-site"
                name="jira-site-url"
                type="url"
                required
                autoFocus
                spellCheck={false}
                value={siteUrl}
                onChange={(e) => setSiteUrl(e.target.value)}
                placeholder="https://your-company.atlassian.net"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
              />
            </div>

            <div>
              <label htmlFor="jira-email" className="mb-1.5 block text-xs font-medium text-slate-700">
                Atlassian Account Email (optional for Data Center PAT)
              </label>
              <input
                id="jira-email"
                name="jira-email"
                type="email"
                spellCheck={false}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
              />
            </div>

            <div>
              <label htmlFor="jira-token" className="mb-1.5 block text-xs font-medium text-slate-700">
                API Token <span aria-hidden="true" className="text-red-500">*</span>
              </label>
              <input
                id="jira-token"
                name="jira-api-token"
                type="password"
                required
                spellCheck={false}
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="ATATT3xFfGF0..."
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
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0052cc] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0043a8] disabled:opacity-60"
              >
                <KeyRound className="h-3.5 w-3.5" />
                {connectMut.isPending ? 'Verifying...' : 'Connect Jira'}
              </button>
            </div>
          </form>
        ) : (
          <>
            {/* Connected Account Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-200/80 bg-blue-50/50 px-4 py-3">
              <div className="flex items-center gap-3">
                {status.avatarUrl ? (
                  <img
                    src={status.avatarUrl}
                    alt={status.accountName}
                    className="h-8 w-8 rounded-full ring-2 ring-white"
                  />
                ) : (
                  <Ticket className="h-5 w-5 text-[#0052cc]" />
                )}
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#0052cc]" />
                    Connected as {status.accountName || status.email}
                  </div>
                  <p className="text-[11px] text-slate-500">{status.siteUrl}</p>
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

            {/* Active Project Sync Bar */}
            {activeProject && isLinked && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
                <div className="text-xs">
                  <span className="text-slate-500">Current project linked to Jira: </span>
                  <span className="font-semibold text-slate-900">
                    {activeProject.jiraProjectKey}{' '}
                    {activeProject.jiraProjectName ? `(${activeProject.jiraProjectName})` : ''}
                  </span>
                  {activeProject.jiraLastSyncedAt && (
                    <span className="ml-2 text-[11px] text-slate-400">
                      Last synced {new Date(activeProject.jiraLastSyncedAt).toLocaleTimeString()}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => syncNowMut.mutate()}
                  disabled={syncNowMut.isPending}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0052cc] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0043a8] disabled:opacity-60"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncNowMut.isPending ? 'animate-spin' : ''}`} />
                  Sync Now
                </button>
              </div>
            )}

            {/* Optional JQL Filter */}
            <div>
              <label htmlFor="jira-jql" className="mb-1 block text-xs font-medium text-slate-700">
                Optional JQL Filter (e.g., <code className="text-[11px]">assignee = currentUser()</code>)
              </label>
              <div className="flex gap-2">
                <input
                  id="jira-jql"
                  type="text"
                  spellCheck={false}
                  value={customJql}
                  onChange={(e) => setCustomJql(e.target.value)}
                  placeholder='Leave empty to import all issues in the selected Jira project'
                  className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900"
                />
                {customJql.trim() && (
                  <button
                    type="button"
                    disabled={importAsNewMut.isPending}
                    onClick={() =>
                      importAsNewMut.mutate({
                        title: 'Jira JQL Import',
                        jql: customJql.trim(),
                      })
                    }
                    className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#0052cc] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0043a8]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Import JQL
                  </button>
                )}
              </div>
            </div>

            {syncMessage && (
              <p role="status" className="rounded-xl bg-blue-50 px-3.5 py-2 text-xs font-medium text-[#0052cc]">
                {syncMessage}
              </p>
            )}
            {(linkAndSyncMut.error || importAsNewMut.error || syncNowMut.error) && (
              <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2 text-xs text-red-700">
                {(linkAndSyncMut.error || importAsNewMut.error || syncNowMut.error)?.message}
              </p>
            )}

            {/* Jira Projects List */}
            <div>
              <h2 className="mb-2 text-xs font-semibold text-slate-700">Jira Projects</h2>
              {loadingProjects ? (
                <p className="py-8 text-center text-xs text-slate-400">Loading Jira projects...</p>
              ) : (
                <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto rounded-2xl border border-slate-200">
                  {jiraProjects.map((proj) => (
                    <li
                      key={proj.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50/70"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <span className="inline-flex h-7 min-w-10 items-center justify-center rounded-lg bg-[#0052cc]/10 px-2 text-[11px] font-bold text-[#0052cc]">
                          {proj.key}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-slate-900">
                            {proj.name}
                          </div>
                          <div className="text-[11px] capitalize text-slate-400">
                            {proj.projectTypeKey || 'software'}
                          </div>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {activeProject && (
                          <button
                            type="button"
                            disabled={linkAndSyncMut.isPending}
                            onClick={() =>
                              linkAndSyncMut.mutate({
                                projectKey: proj.key,
                                projectName: proj.name,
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
                              projectKey: proj.key,
                              projectName: proj.name,
                              jql: customJql.trim() || undefined,
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-[#0052cc] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#0043a8]"
                        >
                          <Download className="h-3 w-3" />
                          Import Project
                        </button>
                      </div>
                    </li>
                  ))}
                  {jiraProjects.length === 0 && (
                    <li className="py-8 text-center text-xs text-slate-400">
                      No Jira projects returned for this account.
                    </li>
                  )}
                </ul>
              )}
            </div>
          </>
        )}
      </div>
    </Dialog>
  )
}
