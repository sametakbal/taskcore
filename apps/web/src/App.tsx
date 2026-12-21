import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { api } from './api/client'
import { AppShell } from './components/layout/AppShell'
import { LoginPage } from './pages/LoginPage'
import { MyTasksPage } from './pages/MyTasksPage'
import { RegisterPage } from './pages/RegisterPage'
import { SettingsPage } from './pages/SettingsPage'
import { StatisticsPage } from './pages/StatisticsPage'
import { TeamPage } from './pages/TeamPage'
import { WorkspacePage } from './pages/WorkspacePage'

function AuthenticatedApp() {
  const location = useLocation()
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')

  const {
    data: user,
    isLoading: loadingUser,
    isError,
  } = useQuery({
    queryKey: ['me'],
    queryFn: api.me,
    retry: false,
  })

  const { data: workspaces = [] } = useQuery({
    queryKey: ['workspaces'],
    queryFn: api.listWorkspaces,
    enabled: Boolean(user),
  })

  useEffect(() => {
    if (workspaces.length > 0 && !workspaces.some((w) => w.id === activeWorkspaceId)) {
      setActiveWorkspaceId(workspaces[0].id)
    }
  }, [workspaces, activeWorkspaceId])

  if (loadingUser) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f4f5f7] text-xs font-medium text-slate-500">
        Loading TaskCore...
      </div>
    )
  }

  if (isError || !user) {
    return <Navigate to="/login" replace />
  }

  const activeWorkspace = workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0]

  const pageTitleMap: Record<string, string> = {
    '/': 'Tasks',
    '/my-tasks': 'My Tasks',
    '/team': 'Team Settings',
    '/statistics': 'Statistics',
    '/settings': 'Account Settings',
  }

  return (
    <AppShell
      user={user}
      workspaces={workspaces}
      activeWorkspaceId={activeWorkspace?.id ?? null}
      onSelectWorkspace={setActiveWorkspaceId}
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
      pageTitle={pageTitleMap[location.pathname] ?? 'Tasks'}
    >
      <Routes>
        <Route
          path="/"
          element={<WorkspacePage workspace={activeWorkspace} searchQuery={searchQuery} />}
        />
        <Route path="/my-tasks" element={<MyTasksPage searchQuery={searchQuery} />} />
        <Route path="/team" element={<TeamPage user={user} workspace={activeWorkspace} />} />
        <Route path="/statistics" element={<StatisticsPage />} />
        <Route path="/settings" element={<SettingsPage user={user} />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  )
}

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/*" element={<AuthenticatedApp />} />
    </Routes>
  )
}
