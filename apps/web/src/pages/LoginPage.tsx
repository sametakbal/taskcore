import { useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, Layers } from 'lucide-react'
import { api } from '../api/client'

export function LoginPage() {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)

  const loginMut = useMutation({
    mutationFn: () => api.login({ identifier: identifier.trim(), password }),
    onSuccess: (user) => {
      qc.setQueryData(['me'], user)
      navigate('/')
    },
  })

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    loginMut.mutate()
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f4f5f7] px-4 py-10">
      <div className="w-full max-w-md rounded-3xl border border-slate-200/90 bg-white p-8 shadow-xl shadow-slate-200/50">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-900 text-white">
            <Layers className="h-5 w-5" />
          </div>
          <div>
            <div className="text-base font-bold text-slate-900">TaskCore</div>
            <div className="text-xs text-slate-500">Workspace & Kanban Management</div>
          </div>
        </div>

        <h1 className="mt-7 text-xl font-bold tracking-tight text-slate-900">Sign in to your account</h1>
        <p className="mt-1 text-xs text-slate-500">
          Enter your email or username and password to continue.
        </p>

        <form onSubmit={handleSubmit} method="post" className="mt-6 space-y-4">
          <div>
            <label htmlFor="login-email" className="mb-1.5 block text-xs font-medium text-slate-700">
              Email or Username
            </label>
            <input
              id="login-email"
              name="email"
              type="text"
              required
              autoComplete="username"
              spellCheck={false}
              autoCapitalize="none"
              autoCorrect="off"
              enterKeyHint="next"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="sara@taskcore.dev"
              className="min-h-11 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
            />
            <p className="field-error">Error: Please enter your email or username.</p>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label htmlFor="current-password" className="text-xs font-medium text-slate-700">
                Password
              </label>
              <button
                type="button"
                aria-pressed={showPassword}
                aria-describedby="toggle-pass-warning"
                onClick={() => setShowPassword((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900"
              >
                {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                {showPassword ? 'Hide password' : 'Show password'}
              </button>
              <span id="toggle-pass-warning" className="visually-hidden">
                Warning: this will display your password on the screen.
              </span>
            </div>
            <input
              id="current-password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              required
              autoComplete="current-password"
              enterKeyHint="done"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="min-h-11 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
            />
            <p className="field-error">Error: Please enter your password.</p>
          </div>

          {loginMut.error && (
            <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
              {loginMut.error.message}
            </p>
          )}

          <button
            type="submit"
            disabled={loginMut.isPending}
            className="min-h-11 w-full rounded-xl bg-[#1a84ff] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#0f6fe6] disabled:opacity-60"
          >
            {loginMut.isPending ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        {/* Demo Account Helper */}
        <div className="mt-5 rounded-2xl border border-slate-200/80 bg-slate-50/80 p-3.5 text-xs text-slate-600">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="font-semibold text-slate-800">Demo Account:</span>{' '}
              <code className="text-[11px]">sara@taskcore.dev</code>
            </div>
            <button
              type="button"
              onClick={() => {
                setIdentifier('sara@taskcore.dev')
                setPassword('Password123!')
              }}
              className="shrink-0 rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1a84ff] ring-1 ring-slate-200 hover:bg-blue-50"
            >
              Fill Demo
            </button>
          </div>
        </div>

        <p className="mt-6 text-center text-xs text-slate-500">
          Don&apos;t have an account?{' '}
          <Link to="/register" className="font-semibold text-[#1a84ff] hover:underline">
            Create account
          </Link>
        </p>
      </div>
    </div>
  )
}
