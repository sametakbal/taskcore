import { useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  BarChart3,
  Bell,
  Check,
  ChevronsUpDown,
  Hash,
  Home,
  Inbox,
  Layers,
  ListTodo,
  Lock,
  LogOut,
  MessageSquare,
  PanelLeft,
  Plus,
  Search,
  Settings,
  Sparkles,
  Users,
  X,
} from 'lucide-react'
import { api } from '../../api/client'
import type { User, Workspace } from '../../types/api'
import { CreateWorkspaceDialog } from '../modals/CreateWorkspaceDialog'
import { Avatar } from '../ui/Avatar'

interface AppShellProps {
  user: User
  workspaces: Workspace[]
  activeWorkspaceId: string | null
  onSelectWorkspace: (id: string) => void
  searchQuery: string
  onSearchChange: (q: string) => void
  pageTitle: string
  children: ReactNode
}

export function AppShell({
  user,
  workspaces,
  activeWorkspaceId,
  onSelectWorkspace,
  searchQuery,
  onSearchChange,
  pageTitle,
  children,
}: AppShellProps) {
  const location = useLocation()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [createSpaceOpen, setCreateSpaceOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)

  const { data: invitations = [] } = useQuery({
    queryKey: ['invitations'],
    queryFn: api.listInvitations,
  })

  const acceptMut = useMutation({
    mutationFn: (workspaceId: string) => api.acceptInvitation(workspaceId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['invitations'] })
      void qc.invalidateQueries({ queryKey: ['workspaces'] })
    },
  })

  const declineMut = useMutation({
    mutationFn: (workspaceId: string) => api.declineInvitation(workspaceId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['invitations'] })
    },
  })

  const logoutMut = useMutation({
    mutationFn: api.logout,
    onSuccess: () => {
      qc.clear()
      navigate('/login')
    },
  })

  const activeWorkspace = workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0]

  const isBoard = location.pathname === '/'
  const isMyTasks = location.pathname === '/my-tasks'
  const isTeam = location.pathname === '/team'
  const isStats = location.pathname === '/statistics'
  const isSettings = location.pathname === '/settings'

  return (
    <div className="flex min-h-screen bg-[#f4f5f7] p-2 sm:p-3">
      <div className="flex w-full overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-[0_8px_30px_rgb(15_23_42/0.06)]">
        {/* Far-Left Compact Icon Rail (matches example-ui.webp) */}
        <aside
          aria-label="Primary rail"
          className="flex w-14 shrink-0 flex-col items-center justify-between border-r border-slate-200/80 bg-[#f8f9fb] py-4"
        >
          <div className="flex flex-col items-center gap-3">
            <Link
              to="/"
              aria-label="TaskCore Home"
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-zinc-900 text-white shadow-sm"
            >
              <Layers className="h-4.5 w-4.5" />
            </Link>

            <button
              type="button"
              onClick={() => setSidebarOpen((v) => !v)}
              aria-label="Toggle workspace sidebar"
              title="Toggle sidebar"
              className="mt-1 flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-900"
            >
              <PanelLeft className="h-4 w-4" />
            </button>

            <nav className="mt-1 flex flex-col items-center gap-1.5" aria-label="Main views">
              <Link
                to="/"
                title="Workspace Board"
                className={`flex h-9 w-9 items-center justify-center rounded-xl transition ${
                  isBoard
                    ? 'bg-zinc-900 text-white shadow-sm'
                    : 'text-slate-500 hover:bg-slate-200/70 hover:text-slate-900'
                }`}
              >
                <Home className="h-4 w-4" />
              </Link>
              <Link
                to="/my-tasks"
                title="My Tasks"
                className={`flex h-9 w-9 items-center justify-center rounded-xl transition ${
                  isMyTasks
                    ? 'bg-zinc-900 text-white shadow-sm'
                    : 'text-slate-500 hover:bg-slate-200/70 hover:text-slate-900'
                }`}
              >
                <ListTodo className="h-4 w-4" />
              </Link>
              <Link
                to="/team"
                title="Team & Members"
                className={`flex h-9 w-9 items-center justify-center rounded-xl transition ${
                  isTeam
                    ? 'bg-zinc-900 text-white shadow-sm'
                    : 'text-slate-500 hover:bg-slate-200/70 hover:text-slate-900'
                }`}
              >
                <Users className="h-4 w-4" />
              </Link>
              <Link
                to="/statistics"
                title="Statistics"
                className={`flex h-9 w-9 items-center justify-center rounded-xl transition ${
                  isStats
                    ? 'bg-zinc-900 text-white shadow-sm'
                    : 'text-slate-500 hover:bg-slate-200/70 hover:text-slate-900'
                }`}
              >
                <BarChart3 className="h-4 w-4" />
              </Link>
            </nav>
          </div>

          <div className="flex flex-col items-center gap-2">
            <Link
              to="/settings"
              title="Settings"
              className={`flex h-9 w-9 items-center justify-center rounded-xl transition ${
                isSettings
                  ? 'bg-zinc-900 text-white'
                  : 'text-slate-500 hover:bg-slate-200/70 hover:text-slate-900'
              }`}
            >
              <Settings className="h-4 w-4" />
            </Link>
            <button
              type="button"
              onClick={() => logoutMut.mutate()}
              title="Sign Out"
              aria-label="Sign Out"
              className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 transition hover:bg-red-50 hover:text-red-600"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </aside>

        {/* Secondary Sidebar (matches Oripio sidebar in example-ui.webp) */}
        {sidebarOpen && (
          <aside className="hidden w-60 shrink-0 flex-col justify-between border-r border-slate-200/80 bg-[#f8f9fb] px-3.5 py-4 lg:flex">
            <div className="space-y-6 overflow-y-auto">
              {/* Brand / Plan Header */}
              <div className="flex items-center justify-between px-1.5">
                <div>
                  <div className="text-sm font-semibold text-slate-900">TaskCore</div>
                  <div className="text-[11px] text-slate-500">Team Plan</div>
                </div>
                <ChevronsUpDown className="h-4 w-4 text-slate-400" />
              </div>

              {/* Main Menu */}
              <div>
                <div className="mb-1.5 px-2 text-[11px] font-medium text-slate-400">Main Menu</div>
                <nav className="space-y-0.5">
                  <button
                    type="button"
                    onClick={() => setNotifOpen((v) => !v)}
                    className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-200/60 hover:text-slate-900"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Inbox className="h-4 w-4 text-slate-400" />
                      Inbox
                    </span>
                    {invitations.length > 0 && (
                      <span className="rounded-full bg-red-500 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                        {invitations.length}
                      </span>
                    )}
                  </button>
                  <Link
                    to="/my-tasks"
                    className={`flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-medium transition ${
                      isMyTasks
                        ? 'bg-slate-200/80 text-slate-900'
                        : 'text-slate-600 hover:bg-slate-200/60 hover:text-slate-900'
                    }`}
                  >
                    <ListTodo className="h-4 w-4 text-slate-400" />
                    My Tasks
                  </Link>
                  <Link
                    to="/team"
                    className={`flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-medium transition ${
                      isTeam
                        ? 'bg-slate-200/80 text-slate-900'
                        : 'text-slate-600 hover:bg-slate-200/60 hover:text-slate-900'
                    }`}
                  >
                    <Users className="h-4 w-4 text-slate-400" />
                    Team Settings
                  </Link>
                  <Link
                    to="/statistics"
                    className={`flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-medium transition ${
                      isStats
                        ? 'bg-slate-200/80 text-slate-900'
                        : 'text-slate-600 hover:bg-slate-200/60 hover:text-slate-900'
                    }`}
                  >
                    <BarChart3 className="h-4 w-4 text-slate-400" />
                    Statistics
                  </Link>
                </nav>
              </div>

              {/* Work Spaces */}
              <div>
                <div className="mb-1.5 flex items-center justify-between px-2">
                  <span className="text-[11px] font-medium text-slate-400">Work Spaces</span>
                  <button
                    type="button"
                    onClick={() => setCreateSpaceOpen(true)}
                    aria-label="Create new workspace"
                    className="flex h-4 w-4 items-center justify-center rounded bg-[#1a84ff] text-white transition hover:bg-[#0f6fe6]"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                </div>
                <div className="space-y-0.5">
                  {workspaces.map((ws) => {
                    const selected = activeWorkspace?.id === ws.id && isBoard
                    return (
                      <button
                        key={ws.id}
                        type="button"
                        onClick={() => {
                          onSelectWorkspace(ws.id)
                          if (!isBoard) navigate('/')
                        }}
                        className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs font-medium transition ${
                          selected
                            ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200/80'
                            : 'text-slate-600 hover:bg-slate-200/60 hover:text-slate-900'
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <span
                            style={{ backgroundColor: ws.color }}
                            className="flex h-4 w-4 shrink-0 items-center justify-center rounded text-[9px] font-bold text-white"
                          >
                            {ws.name.slice(0, 1).toUpperCase()}
                          </span>
                          <span className="truncate">{ws.name}</span>
                        </span>
                        {ws.isPrivate && <Lock className="h-3 w-3 shrink-0 text-slate-400" />}
                      </button>
                    )
                  })}
                  <button
                    type="button"
                    onClick={() => setCreateSpaceOpen(true)}
                    className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-slate-400 transition hover:bg-slate-200/50 hover:text-slate-700"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    New Space
                  </button>
                </div>
              </div>

              {/* Phase 2 Preview: Channels & Direct Messages */}
              <div>
                <div className="mb-1.5 flex items-center justify-between px-2">
                  <span className="text-[11px] font-medium text-slate-400">Channels</span>
                  <span className="rounded-full bg-slate-200/70 px-1.5 py-0.5 text-[9px] font-semibold text-slate-500">
                    Phase 2
                  </span>
                </div>
                <div className="space-y-0.5 text-xs text-slate-400">
                  <div className="flex items-center gap-2 rounded-xl px-2.5 py-1.5">
                    <Hash className="h-3.5 w-3.5" />
                    Welcome
                  </div>
                  <div className="flex items-center gap-2 rounded-xl px-2.5 py-1.5">
                    <Hash className="h-3.5 w-3.5" />
                    General
                  </div>
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between px-2">
                  <span className="text-[11px] font-medium text-slate-400">Direct Messages</span>
                  <MessageSquare className="h-3 w-3 text-slate-300" />
                </div>
                <p className="px-2.5 text-[11px] text-slate-400">
                  Realtime chat arrives in Phase 2 via Go WebSockets.
                </p>
              </div>
            </div>

            <div className="mt-4 flex items-center gap-2 rounded-xl bg-white p-2.5 ring-1 ring-slate-200/80">
              <Sparkles className="h-4 w-4 shrink-0 text-[#1a84ff]" />
              <div className="min-w-0 text-[11px] text-slate-500">
                <span className="font-semibold text-slate-800">TaskCore v2</span> · Go + React
              </div>
            </div>
          </aside>
        )}

        {/* Right Main Content Column */}
        <div className="flex min-w-0 flex-1 flex-col bg-white">
          {/* Top Bar */}
          <header className="relative flex h-14 shrink-0 items-center justify-between gap-4 border-b border-slate-200/80 px-5 sm:px-7">
            <h1 className="text-sm font-semibold text-slate-900">{pageTitle}</h1>

            <div className="flex items-center gap-3">
              {/* Semantic <search> landmark */}
              <search className="hidden sm:block">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    aria-label="Search tasks"
                    value={searchQuery}
                    onChange={(e) => onSearchChange(e.target.value)}
                    placeholder="Search"
                    className="w-56 rounded-full border border-slate-200/90 bg-slate-50 py-1.5 pr-3 pl-8 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#1a84ff] focus:bg-white md:w-64"
                  />
                </div>
              </search>

              {/* Notifications / Invitations */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((v) => !v)}
                  aria-label="Notifications"
                  className="relative flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 text-slate-600 transition hover:bg-slate-50"
                >
                  <Bell className="h-4 w-4" />
                  {invitations.length > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
                      {invitations.length}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 z-30 mt-2 w-80 rounded-2xl border border-slate-200 bg-white p-3 shadow-xl">
                    <div className="mb-2 flex items-center justify-between px-1">
                      <span className="text-xs font-semibold text-slate-900">
                        Workspace Invitations
                      </span>
                      <button
                        type="button"
                        onClick={() => setNotifOpen(false)}
                        className="rounded p-1 text-slate-400 hover:bg-slate-100"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    {invitations.length === 0 ? (
                      <p className="py-5 text-center text-xs text-slate-400">
                        You are all caught up!
                      </p>
                    ) : (
                      <ul className="space-y-2">
                        {invitations.map((inv) => (
                          <li
                            key={inv.workspaceId}
                            className="rounded-xl border border-slate-100 bg-slate-50/70 p-3"
                          >
                            <p className="text-xs text-slate-700">
                              <span className="font-semibold text-slate-900">
                                {inv.invitedByName || 'A teammate'}
                              </span>{' '}
                              invited you to{' '}
                              <span className="font-semibold text-slate-900">
                                {inv.workspaceName}
                              </span>
                            </p>
                            <div className="mt-2.5 flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => acceptMut.mutate(inv.workspaceId)}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#1a84ff] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#0f6fe6]"
                              >
                                <Check className="h-3 w-3" />
                                Accept
                              </button>
                              <button
                                type="button"
                                onClick={() => declineMut.mutate(inv.workspaceId)}
                                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
                              >
                                Decline
                              </button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>

              <Link to="/settings" title={user.fullName} className="flex items-center gap-2">
                <Avatar name={user.fullName} color={user.avatarColor} size="md" online />
              </Link>
            </div>
          </header>

          {/* Main Workspace Canvas */}
          <main className="flex-1 overflow-y-auto px-5 py-6 sm:px-7">{children}</main>
        </div>
      </div>

      <CreateWorkspaceDialog
        open={createSpaceOpen}
        onClose={() => setCreateSpaceOpen(false)}
        onCreated={(ws) => {
          onSelectWorkspace(ws.id)
          navigate('/')
        }}
      />
    </div>
  )
}
