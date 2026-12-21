import { useQuery } from '@tanstack/react-query'
import { api } from '../../api/client'
import { Avatar } from '../ui/Avatar'
import { Dialog } from '../ui/Dialog'

interface ActivityDialogProps {
  open: boolean
  workspaceId: string
  workspaceName: string
  onClose: () => void
}

const ACTION_LABELS: Record<string, string> = {
  created_project: 'created project',
  created_task: 'created task',
  moved_task_todo: 'moved to To Do',
  moved_task_in_progress: 'started working on',
  moved_task_review: 'moved to Review',
  moved_task_completed: 'completed',
  invited_member: 'invited teammate',
  joined_workspace: 'joined the workspace',
  connected_github: 'connected GitHub account',
  synced_github: 'synced GitHub issues for',
  connected_jira: 'connected Jira site',
  synced_jira: 'synced Jira issues for',
}

export function ActivityDialog({
  open,
  workspaceId,
  workspaceName,
  onClose,
}: ActivityDialogProps) {
  const { data: logs = [], isLoading } = useQuery({
    queryKey: ['activity', workspaceId],
    queryFn: () => api.listActivity(workspaceId),
    enabled: open && Boolean(workspaceId),
  })

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`${workspaceName} Activity`}
      subtitle="Recent workspace changes and task updates"
    >
      {isLoading ? (
        <p className="py-8 text-center text-xs text-slate-400">Loading activity...</p>
      ) : logs.length === 0 ? (
        <p className="py-8 text-center text-xs text-slate-500">No recent activity yet.</p>
      ) : (
        <ul className="space-y-3">
          {logs.map((log) => (
            <li key={log.id} className="flex items-start gap-3 rounded-xl bg-slate-50/80 p-3">
              <Avatar name={log.actorName} color={log.actorAvatarColor} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="text-xs text-slate-700">
                  <span className="font-semibold text-slate-900">{log.actorName}</span>{' '}
                  {ACTION_LABELS[log.action] ?? log.action}{' '}
                  {log.entityTitle && (
                    <span className="font-medium text-slate-900">&ldquo;{log.entityTitle}&rdquo;</span>
                  )}
                </p>
                <span className="mt-0.5 block text-[11px] text-slate-400">
                  {new Date(log.createdAt).toLocaleString()}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  )
}
