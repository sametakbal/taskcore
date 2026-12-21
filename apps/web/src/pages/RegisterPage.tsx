import { useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, Layers } from 'lucide-react'
import { api } from '../api/client'

export function RegisterPage() {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)

  const registerMut = useMutation({
    mutationFn: () =>
      api.register({
        fullName: fullName.trim(),
        email: email.trim(),
        password,
      }),
    onSuccess: (user) => {
      qc.setQueryData(['me'], user)
      navigate('/')
    },
  })

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    registerMut.mutate()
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
            <div className="text-xs text-slate-500">Create your team workspace</div>
          </div>
        </div>

        <h1 className="mt-7 text-xl font-bold tracking-tight text-slate-900">Create your account</h1>
        <p className="mt-1 text-xs text-slate-500">
          Start organizing projects and Kanban tasks in seconds.
        </p>

        <form onSubmit={handleSubmit} method="post" className="mt-6 space-y-4">
          <div>
            <label htmlFor="full-name" className="mb-1.5 block text-xs font-medium text-slate-700">
              Full Name
            </label>
            <input
              id="full-name"
              name="full-name"
              type="text"
              required
              autoComplete="name"
              enterKeyHint="next"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Samet Akbal"
              className="min-h-11 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
            />
            <p className="field-error">Error: Please enter your full name.</p>
          </div>

          <div>
            <label htmlFor="email" className="mb-1 block text-xs font-medium text-slate-700">
              Email Address
            </label>
            <span id="email-hint" className="mb-1.5 block text-[11px] text-slate-500">
              Format: you@example.com
            </span>
            <input
              id="email"
              name="email"
              type="email"
              required
              autoComplete="username"
              spellCheck={false}
              enterKeyHint="next"
              aria-describedby="email-hint"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="min-h-11 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
            />
            <p className="field-error">Error: Enter an email address in the format you@example.com.</p>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label htmlFor="new-password" className="text-xs font-medium text-slate-700">
                Password
              </label>
              <button
                type="button"
                aria-pressed={showPassword}
                aria-describedby="signup-pass-warning"
                onClick={() => setShowPassword((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900"
              >
                {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                {showPassword ? 'Hide password' : 'Show password'}
              </button>
              <span id="signup-pass-warning" className="visually-hidden">
                Warning: this will display your password on the screen.
              </span>
            </div>
            <span id="password-constraints" className="mb-1.5 block text-[11px] text-slate-500">
              At least 8 characters.
            </span>
            <input
              id="new-password"
              name="new-password"
              type={showPassword ? 'text' : 'password'}
              required
              minLength={8}
              autoComplete="new-password"
              enterKeyHint="done"
              aria-describedby="password-constraints"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="min-h-11 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
            />
            <p className="field-error">Error: Password must be at least 8 characters.</p>
          </div>

          {registerMut.error && (
            <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
              {registerMut.error.message}
            </p>
          )}

          <button
            type="submit"
            disabled={registerMut.isPending}
            className="min-h-11 w-full rounded-xl bg-[#1a84ff] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#0f6fe6] disabled:opacity-60"
          >
            {registerMut.isPending ? 'Creating account...' : 'Create Account'}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-slate-500">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-[#1a84ff] hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  )
}
