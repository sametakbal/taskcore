import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { UserPlus } from 'lucide-react'
import { api } from '../../api/client'
import { Avatar } from '../ui/Avatar'
import { Dialog } from '../ui/Dialog'

interface InviteMemberDialogProps {
  open: boolean
  workspaceId: string
  workspaceName: string
  onClose: () => void
}

export function InviteMemberDialog({
  open,
  workspaceId,
  workspaceName,
  onClose,
}: InviteMemberDialogProps) {
  const qc = useQueryClient()
  const [identifier, setIdentifier] = useState('')
  const [role, setRole] = useState<'member' | 'admin'>('member')
  const [successMsg, setSuccessMsg] = useState('')

  const { data: suggestions = [] } = useQuery({
    queryKey: ['user-search', identifier],
    queryFn: () => api.searchUsers(identifier),
    enabled: open && identifier.trim().length >= 2,
  })

  const inviteMut = useMutation({
    mutationFn: (target: string) =>
      api.inviteMember(workspaceId, { identifier: target, role }),
    onSuccess: (res) => {
      setSuccessMsg(`Invitation sent to ${res.name}`)
      setIdentifier('')
      void qc.invalidateQueries({ queryKey: ['members', workspaceId] })
    },
  })

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!identifier.trim()) return
    setSuccessMsg('')
    inviteMut.mutate(identifier.trim())
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`Invite to ${workspaceName}`}
      subtitle="Search registered teammates by email or username"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="invite-identifier" className="mb-1 block text-xs font-medium text-slate-700">
            Email or Username
          </label>
          <input
            id="invite-identifier"
            type="text"
            required
            autoFocus
            spellCheck={false}
            autoCapitalize="none"
            value={identifier}
            onChange={(e) => {
              setIdentifier(e.target.value)
              setSuccessMsg('')
            }}
            placeholder="e.g., alexandra@taskcore.dev"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
          />
        </div>

        {suggestions.length > 0 && (
          <ul className="max-h-40 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200">
            {suggestions.map((u) => (
              <li key={u.id}>
                <button
                  type="button"
                  onClick={() => setIdentifier(u.email)}
                  className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-slate-50"
                >
                  <div className="flex items-center gap-2.5">
                    <Avatar name={u.fullName} color={u.avatarColor} size="xs" />
                    <div>
                      <div className="text-xs font-medium text-slate-900">{u.fullName}</div>
                      <div className="text-[11px] text-slate-500">{u.email}</div>
                    </div>
                  </div>
                  <span className="text-[11px] font-medium text-[#1a84ff]">Select</span>
                </button>
              </li>
            ))}
          </ul>
        )}

        <div>
          <label htmlFor="invite-role" className="mb-1 block text-xs font-medium text-slate-700">
            Role
          </label>
          <select
            id="invite-role"
            value={role}
            onChange={(e) => setRole(e.target.value as 'member' | 'admin')}
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
          >
            <option value="member">Member — can create and manage tasks</option>
            <option value="admin">Admin — can also invite and manage teammates</option>
          </select>
        </div>

        {inviteMut.error && (
          <p role="alert" className="text-xs text-red-600">
            {inviteMut.error.message}
          </p>
        )}
        {successMsg && (
          <p role="status" className="text-xs font-medium text-emerald-600">
            {successMsg}
          </p>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Close
          </button>
          <button
            type="submit"
            disabled={inviteMut.isPending}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1a84ff] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0f6fe6] disabled:opacity-60"
          >
            <UserPlus className="h-3.5 w-3.5" />
            {inviteMut.isPending ? 'Sending...' : 'Send Invite'}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
