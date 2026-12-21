import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import {
  Calendar,
  GitBranch,
  ListChecks,
  ListTodo,
  MessageSquare,
  MoreHorizontal,
  Ticket,
} from 'lucide-react'
import type { Task } from '../../types/api'
import { AvatarStack } from '../ui/Avatar'

interface TaskCardProps {
  task: Task
  onOpen: (task: Task) => void
  isOverlay?: boolean
}

function formatDueDate(raw: string | null) {
  if (!raw) return 'No due date'
  const [y, m, d] = raw.split('-')
  if (!y || !m || !d) return raw
  return `${d}/${m}/${y}`
}

function getProgressMeta(task: Task) {
  if (task.status === 'completed') {
    const total = Math.max(task.subtaskTotal, 1)
    const done = task.subtaskTotal > 0 ? task.subtaskCompleted : 1
    return {
      label: 'Completed',
      ratio: `${done}/${total}`,
      percent: Math.round((done / total) * 100),
      barClass: 'bg-[#1a84ff]',
    }
  }
  if (task.subtaskTotal === 0) {
    const pct = task.status === 'todo' ? 0 : task.status === 'in_progress' ? 40 : 75
    const label =
      task.status === 'todo'
        ? 'Not Started'
        : task.status === 'review'
          ? 'Pending'
          : 'In Progress'
    return { label, ratio: '0/0', percent: pct, barClass: 'bg-[#1a84ff]' }
  }
  const percent = Math.round((task.subtaskCompleted / task.subtaskTotal) * 100)
  const label =
    task.subtaskCompleted === 0
      ? 'Not Started'
      : task.subtaskCompleted === task.subtaskTotal
        ? 'Completed'
        : task.status === 'review'
          ? 'Pending'
          : 'Progress'
  return {
    label,
    ratio: `${task.subtaskCompleted}/${task.subtaskTotal}`,
    percent,
    barClass: 'bg-[#1a84ff]',
  }
}

export function TaskCard({ task, onOpen, isOverlay }: TaskCardProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: task.id,
    data: { type: 'task', task },
  })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  }

  const progress = getProgressMeta(task)

  return (
    <article
      ref={isOverlay ? undefined : setNodeRef}
      style={isOverlay ? undefined : style}
      {...(isOverlay ? {} : attributes)}
      {...(isOverlay ? {} : listeners)}
      onClick={() => onOpen(task)}
      className={`group cursor-grab rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(16,24,40,0.03)] transition active:cursor-grabbing ${
        isDragging ? 'opacity-40 ring-2 ring-[#1a84ff]/40' : 'hover:border-slate-300/90 hover:shadow-md'
      } ${isOverlay ? 'rotate-1 shadow-xl ring-2 ring-[#1a84ff]/30' : ''}`}
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-[14px] font-semibold leading-snug text-slate-900 group-hover:text-[#1a84ff]">
          {task.title}
        </h3>
        <button
          type="button"
          aria-label={`Open ${task.title}`}
          onClick={(e) => {
            e.stopPropagation()
            onOpen(task)
          }}
          className="rounded-md p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
        >
          <MoreHorizontal className="h-4 w-4" />
        </button>
      </div>

      {task.description && (
        <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-500">
          {task.description}
        </p>
      )}

      {/* Progress Row */}
      <div className="mt-4">
        <div className="flex items-center justify-between text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-600">
            <ListChecks className="h-3.5 w-3.5 text-slate-400" />
            {progress.label}
          </span>
          <span className="font-medium tabular-nums text-slate-500">{progress.ratio}</span>
        </div>
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className={`h-full rounded-full transition-all duration-300 ${progress.barClass}`}
            style={{ width: `${Math.max(progress.percent, task.subtaskCompleted > 0 || task.status === 'completed' ? 8 : 0)}%` }}
          />
        </div>
      </div>

      {/* Assignees Row */}
      <div className="mt-4 flex items-center justify-between">
        <span className="text-xs text-slate-500">Assigned for</span>
        <AvatarStack users={task.assignees} max={3} />
      </div>

      {/* Footer Meta Row */}
      <div className="mt-3.5 flex items-center justify-between border-t border-slate-100 pt-3 text-[11px] text-slate-500">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <Calendar className="h-3.5 w-3.5 text-slate-400" />
            {formatDueDate(task.dueDate)}
          </span>
          {task.githubIssueNumber && (
            <a
              href={task.githubIssueUrl || '#'}
              target="_blank"
              rel="noreferrer"
              onClick={(e) => e.stopPropagation()}
              title={`Open GitHub Issue #${task.githubIssueNumber}`}
              className="inline-flex items-center gap-1 rounded-full bg-zinc-900 px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-[#1a84ff]"
            >
              <GitBranch className="h-2.5 w-2.5" />#{task.githubIssueNumber}
            </a>
          )}
          {task.jiraIssueKey && (
            <a
              href={task.jiraIssueUrl || '#'}
              target="_blank"
              rel="noreferrer"
              onClick={(e) => e.stopPropagation()}
              title={`Open Jira Issue ${task.jiraIssueKey}`}
              className="inline-flex items-center gap-1 rounded-full bg-[#0052cc] px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-[#0043a8]"
            >
              <Ticket className="h-2.5 w-2.5" />
              {task.jiraIssueKey}
            </a>
          )}
        </div>
        <div className="flex items-center gap-3 tabular-nums">
          <span className="inline-flex items-center gap-1" title="Subtasks">
            <ListTodo className="h-3.5 w-3.5 text-slate-400" />
            {task.subtaskTotal}
          </span>
          <span className="inline-flex items-center gap-1" title="Comments">
            <MessageSquare className="h-3.5 w-3.5 text-slate-400" />
            {task.commentCount}
          </span>
        </div>
      </div>
    </article>
  )
}
