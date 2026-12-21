import { useEffect, useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '../../api/client'
import type { TaskStatus, WorkspaceMember } from '../../types/api'
import { Avatar } from '../ui/Avatar'
import { Dialog } from '../ui/Dialog'

interface CreateTaskDialogProps {
  open: boolean
  projectId: string
  githubRepoLabel?: string
  defaultStatus: TaskStatus
  members: WorkspaceMember[]
  onClose: () => void
}

export function CreateTaskDialog({
  open,
  projectId,
  githubRepoLabel,
  defaultStatus,
  members,
  onClose,
}: CreateTaskDialogProps) {
  const qc = useQueryClient()
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [status, setStatus] = useState<TaskStatus>(defaultStatus)
  const [dueDate, setDueDate] = useState('')
  const [subtasksText, setSubtasksText] = useState('')
  const [assigneeIds, setAssigneeIds] = useState<string[]>([])
  const [createGitHubIssue, setCreateGitHubIssue] = useState(false)

  useEffect(() => {
    if (open) {
      setStatus(defaultStatus)
      setTitle('')
      setDescription('')
      setDueDate('')
      setSubtasksText('')
      setAssigneeIds([])
      setCreateGitHubIssue(Boolean(githubRepoLabel))
    }
  }, [open, defaultStatus, githubRepoLabel])

  const createMut = useMutation({
    mutationFn: () =>
      api.createTask(projectId, {
        title: title.trim(),
        description: description.trim(),
        status,
        dueDate: dueDate || null,
        assigneeIds,
        subtasks: subtasksText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        createGitHubIssue,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['tasks', projectId] })
      void qc.invalidateQueries({ queryKey: ['stats'] })
      onClose()
    },
  })

  const toggleAssignee = (uid: string) => {
    setAssigneeIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid],
    )
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return
    createMut.mutate()
  }

  const acceptedMembers = members.filter((m) => m.status === 'accepted')

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="New Task"
      subtitle="Add a task card to your Kanban board"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="new-task-title" className="mb-1 block text-xs font-medium text-slate-700">
            Task Title <span aria-hidden="true" className="text-red-500">*</span>
          </label>
          <input
            id="new-task-title"
            name="title"
            type="text"
            required
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Wireframing Dashboard"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
          />
        </div>

        <div>
          <label htmlFor="new-task-desc" className="mb-1 block text-xs font-medium text-slate-700">
            Description
          </label>
          <textarea
            id="new-task-desc"
            name="description"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Briefly describe the goal and scope..."
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="new-task-status" className="mb-1 block text-xs font-medium text-slate-700">
              Column
            </label>
            <select
              id="new-task-status"
              name="status"
              value={status}
              onChange={(e) => setStatus(e.target.value as TaskStatus)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
            >
              <option value="todo">To Do</option>
              <option value="in_progress">In Progress</option>
              <option value="review">Review</option>
              <option value="completed">Completed</option>
            </select>
          </div>
          <div>
            <label htmlFor="new-task-due" className="mb-1 block text-xs font-medium text-slate-700">
              Due Date
            </label>
            <input
              id="new-task-due"
              name="dueDate"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
            />
          </div>
        </div>

        <div>
          <label htmlFor="new-task-subtasks" className="mb-1 block text-xs font-medium text-slate-700">
            Initial Subtasks (one per line)
          </label>
          <textarea
            id="new-task-subtasks"
            rows={3}
            value={subtasksText}
            onChange={(e) => setSubtasksText(e.target.value)}
            placeholder={"Create wireframes\nReview with engineering"}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900"
          />
        </div>

        {acceptedMembers.length > 0 && (
          <div>
            <span className="mb-2 block text-xs font-medium text-slate-700">Assignees</span>
            <div className="flex flex-wrap gap-2">
              {acceptedMembers.map((m) => {
                const selected = assigneeIds.includes(m.id)
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => toggleAssignee(m.id)}
                    className={`inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                      selected
                        ? 'border-[#1a84ff] bg-blue-50 text-[#1a84ff]'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Avatar name={m.fullName} color={m.avatarColor} size="xs" />
                    {m.fullName}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {githubRepoLabel && (
          <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5">
            <input
              type="checkbox"
              checked={createGitHubIssue}
              onChange={(e) => setCreateGitHubIssue(e.target.checked)}
              className="h-4 w-4 rounded accent-[#1a84ff]"
            />
            <span className="text-xs text-slate-700">
              Also open a GitHub Issue in <strong className="font-semibold">{githubRepoLabel}</strong>
            </span>
          </label>
        )}

        {createMut.error && (
          <p role="alert" className="text-xs text-red-600">
            {createMut.error.message}
          </p>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={createMut.isPending}
            className="rounded-xl bg-[#1a84ff] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0f6fe6] disabled:opacity-60"
          >
            {createMut.isPending ? 'Creating...' : 'Create Task'}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
