import { useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Eye, EyeOff } from 'lucide-react'
import { api } from '../api/client'
import { Avatar } from '../components/ui/Avatar'
import type { User } from '../types/api'

export function SettingsPage({ user }: { user: User }) {
  const qc = useQueryClient()
  const [fullName, setFullName] = useState(user.fullName)
  const [username, setUsername] = useState(user.username)
  const [about, setAbout] = useState(user.about)
  const [profileSaved, setProfileSaved] = useState(false)

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [showNew, setShowNew] = useState(false)
  const [passwordSaved, setPasswordSaved] = useState(false)

  const profileMut = useMutation({
    mutationFn: () => api.updateProfile({ fullName, username, about }),
    onSuccess: (updated) => {
      qc.setQueryData(['me'], updated)
      setProfileSaved(true)
    },
  })

  const passwordMut = useMutation({
    mutationFn: () => api.changePassword({ currentPassword, newPassword }),
    onSuccess: () => {
      setCurrentPassword('')
      setNewPassword('')
      setPasswordSaved(true)
    },
  })

  const handleProfile = (e: FormEvent) => {
    e.preventDefault()
    setProfileSaved(false)
    profileMut.mutate()
  }

  const handlePassword = (e: FormEvent) => {
    e.preventDefault()
    setPasswordSaved(false)
    passwordMut.mutate()
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h2 className="text-xl font-bold tracking-tight text-slate-900">Account Settings</h2>
        <p className="mt-1 text-xs text-slate-500">
          Update your profile details and keep your account secure.
        </p>
      </div>

      {/* Profile Form */}
      <form
        onSubmit={handleProfile}
        aria-labelledby="profile-heading"
        className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-6"
      >
        <div className="flex items-center gap-3 pb-2">
          <Avatar name={user.fullName} color={user.avatarColor} size="lg" />
          <div>
            <h3 id="profile-heading" className="text-sm font-semibold text-slate-900">
              Profile Information
            </h3>
            <p className="text-xs text-slate-500">{user.email}</p>
          </div>
        </div>

        <div>
          <label htmlFor="settings-fullname" className="mb-1 block text-xs font-medium text-slate-700">
            Full Name
          </label>
          <input
            id="settings-fullname"
            name="fullName"
            type="text"
            required
            autoComplete="name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label htmlFor="settings-username" className="mb-1 block text-xs font-medium text-slate-700">
            Username
          </label>
          <input
            id="settings-username"
            name="username"
            type="text"
            required
            autoComplete="username"
            spellCheck={false}
            autoCapitalize="none"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label htmlFor="settings-about" className="mb-1 block text-xs font-medium text-slate-700">
            Bio / Role
          </label>
          <textarea
            id="settings-about"
            name="about"
            rows={3}
            value={about}
            onChange={(e) => setAbout(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
        </div>

        {profileMut.error && (
          <p role="alert" className="text-xs text-red-600">
            {profileMut.error.message}
          </p>
        )}
        {profileSaved && (
          <p role="status" className="text-xs font-medium text-emerald-600">
            Profile updated successfully.
          </p>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={profileMut.isPending}
            className="rounded-xl bg-[#1a84ff] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0f6fe6] disabled:opacity-60"
          >
            {profileMut.isPending ? 'Saving...' : 'Save Profile'}
          </button>
        </div>
      </form>

      {/* Password Change Form */}
      <form
        onSubmit={handlePassword}
        aria-labelledby="password-heading"
        className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-6"
      >
        <div>
          <h3 id="password-heading" className="text-sm font-semibold text-slate-900">
            Change Password
          </h3>
          <p className="text-xs text-slate-500">Passwords are encrypted with Argon2id.</p>
        </div>

        <div>
          <label htmlFor="current-password" className="mb-1 block text-xs font-medium text-slate-700">
            Current Password
          </label>
          <input
            id="current-password"
            name="current-password"
            type="password"
            required
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between">
            <label htmlFor="new-password" className="text-xs font-medium text-slate-700">
              New Password
            </label>
            <button
              type="button"
              aria-pressed={showNew}
              onClick={() => setShowNew((v) => !v)}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-800"
            >
              {showNew ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              {showNew ? 'Hide' : 'Show'}
            </button>
          </div>
          <span id="new-password-hint" className="mb-1.5 block text-[11px] text-slate-500">
            At least 8 characters.
          </span>
          <input
            id="new-password"
            name="new-password"
            type={showNew ? 'text' : 'password'}
            required
            minLength={8}
            autoComplete="new-password"
            aria-describedby="new-password-hint"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
          <p className="field-error">Error: Password must be at least 8 characters.</p>
        </div>

        {passwordMut.error && (
          <p role="alert" className="text-xs text-red-600">
            {passwordMut.error.message}
          </p>
        )}
        {passwordSaved && (
          <p role="status" className="text-xs font-medium text-emerald-600">
            Password updated successfully.
          </p>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={passwordMut.isPending}
            className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
          >
            {passwordMut.isPending ? 'Updating...' : 'Update Password'}
          </button>
        </div>
      </form>
    </div>
  )
}
