import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Shield, Trash2, UserPlus } from 'lucide-react'
import { api } from '../api/client'
import { InviteMemberDialog } from '../components/modals/InviteMemberDialog'
import { Avatar } from '../components/ui/Avatar'
import type { User, Workspace } from '../types/api'

interface TeamPageProps {
  user: User
  workspace: Workspace | undefined
}

export function TeamPage({ user, workspace }: TeamPageProps) {
  const qc = useQueryClient()
  const [inviteOpen, setInviteOpen] = useState(false)

  const workspaceId = workspace?.id ?? ''
  const { data: members = [], isLoading } = useQuery({
    queryKey: ['members', workspaceId],
    queryFn: () => api.listMembers(workspaceId),
    enabled: Boolean(workspaceId),
  })

  const removeMut = useMutation({
    mutationFn: (userId: string) => api.removeMember(workspaceId, userId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['members', workspaceId] })
      void qc.invalidateQueries({ queryKey: ['workspaces'] })
    },
  })

  if (!workspace) {
    return (
      <div className="py-16 text-center text-sm text-slate-500">
        Select a workspace from the sidebar to manage its team.
      </div>
    )
  }

  const canManage = workspace.memberRole === 'owner' || workspace.memberRole === 'admin'

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900">
            {workspace.name} — Team Members
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Invite teammates to collaborate on projects and Kanban tasks.
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={() => setInviteOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#1a84ff] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#0f6fe6]"
          >
            <UserPlus className="h-3.5 w-3.5" />
            Invite Member
          </button>
        )}
      </div>

      {isLoading ? (
        <div className="h-48 animate-pulse rounded-2xl bg-slate-100" />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50/80 text-slate-500">
              <tr>
                <th className="px-5 py-3 font-semibold">Member</th>
                <th className="px-5 py-3 font-semibold">Role</th>
                <th className="px-5 py-3 font-semibold">Status</th>
                <th className="px-5 py-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {members.map((m) => (
                <tr key={m.id}>
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-3">
                      <Avatar name={m.fullName} color={m.avatarColor} size="md" />
                      <div>
                        <div className="font-semibold text-slate-900">
                          {m.fullName}{' '}
                          {m.id === user.id && (
                            <span className="ml-1 text-[10px] font-normal text-slate-400">(You)</span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          @{m.username} · {m.email}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-3.5">
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium capitalize text-slate-700">
                      <Shield className="h-3 w-3 text-slate-400" />
                      {m.role}
                    </span>
                  </td>
                  <td className="px-5 py-3.5">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        m.status === 'accepted'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {m.status === 'accepted' ? 'Active' : 'Pending Invite'}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    {canManage && m.role !== 'owner' && m.id !== user.id && (
                      <button
                        type="button"
                        onClick={() => removeMut.mutate(m.id)}
                        disabled={removeMut.isPending}
                        className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Remove
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <InviteMemberDialog
        open={inviteOpen}
        workspaceId={workspace.id}
        workspaceName={workspace.name}
        onClose={() => setInviteOpen(false)}
      />
    </div>
  )
}
