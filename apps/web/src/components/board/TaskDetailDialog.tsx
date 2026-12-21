import { useEffect, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Plus, Send, Trash2 } from 'lucide-react'
import { api } from '../../api/client'
import type { TaskStatus, WorkspaceMember } from '../../types/api'
import { Avatar } from '../ui/Avatar'
import { Dialog } from '../ui/Dialog'

interface TaskDetailDialogProps {
  taskId: string | null
  projectId: string
  members: WorkspaceMember[]
  onClose: () => void
}

export function TaskDetailDialog({
  taskId,
  projectId,
  members,
  onClose,
}: TaskDetailDialogProps) {
  const qc = useQueryClient()
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [status, setStatus] = useState<TaskStatus>('todo')
  const [dueDate, setDueDate] = useState('')
  const [assigneeIds, setAssigneeIds] = useState<string[]>([])
  const [newSubtask, setNewSubtask] = useState('')
  const [newComment, setNewComment] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)

  const { data: detail, isLoading } = useQuery({
    queryKey: ['task-detail', taskId],
    queryFn: () => api.getTaskDetail(taskId!),
    enabled: Boolean(taskId),
  })

  useEffect(() => {
    if (detail) {
      setTitle(detail.title)
      setDescription(detail.description)
      setStatus(detail.status)
      setDueDate(detail.dueDate ?? '')
      setAssigneeIds(detail.assignees.map((a) => a.id))
      setConfirmDelete(false)
    }
  }, [detail])

  const invalidateAll = () => {
    void qc.invalidateQueries({ queryKey: ['tasks', projectId] })
    void qc.invalidateQueries({ queryKey: ['task-detail', taskId] })
    void qc.invalidateQueries({ queryKey: ['stats'] })
  }

  const updateMut = useMutation({
    mutationFn: () =>
      api.updateTask(taskId!, {
        title,
        description,
        status,
        dueDate: dueDate || null,
        assigneeIds,
      }),
    onSuccess: () => {
      invalidateAll()
      onClose()
    },
  })

  const deleteMut = useMutation({
    mutationFn: () => api.deleteTask(taskId!),
    onSuccess: () => {
      invalidateAll()
      onClose()
    },
  })

  const addSubtaskMut = useMutation({
    mutationFn: (stTitle: string) => api.createSubtask(taskId!, stTitle),
    onSuccess: () => {
      setNewSubtask('')
      invalidateAll()
    },
  })

  const toggleSubtaskMut = useMutation({
    mutationFn: (subtaskId: string) => api.toggleSubtask(subtaskId),
    onSuccess: invalidateAll,
  })

  const deleteSubtaskMut = useMutation({
    mutationFn: (subtaskId: string) => api.deleteSubtask(subtaskId),
    onSuccess: invalidateAll,
  })

  const commentMut = useMutation({
    mutationFn: (body: string) => api.createComment(taskId!, body),
    onSuccess: () => {
      setNewComment('')
      invalidateAll()
    },
  })

  const toggleAssignee = (userId: string) => {
    setAssigneeIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId],
    )
  }

  const handleSave = (e: FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return
    updateMut.mutate()
  }

  const handleAddSubtask = (e: FormEvent) => {
    e.preventDefault()
    if (!newSubtask.trim()) return
    addSubtaskMut.mutate(newSubtask.trim())
  }

  const handleAddComment = (e: FormEvent) => {
    e.preventDefault()
    if (!newComment.trim()) return
    commentMut.mutate(newComment.trim())
  }

  const acceptedMembers = members.filter((m) => m.status === 'accepted')

  return (
    <Dialog
      open={Boolean(taskId)}
      onClose={onClose}
      title={detail ? detail.title : 'Task Details'}
      subtitle="Update fields, checklist items, assignees, and comments"
      maxWidthClass="max-w-2xl"
    >
      {isLoading || !detail ? (
        <div className="py-12 text-center text-sm text-slate-400">Loading task...</div>
      ) : (
        <div className="space-y-6">
          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label htmlFor="edit-task-title" className="mb-1 block text-xs font-medium text-slate-700">
                Title
              </label>
              <input
                id="edit-task-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div>
              <label htmlFor="edit-task-desc" className="mb-1 block text-xs font-medium text-slate-700">
                Description
              </label>
              <textarea
                id="edit-task-desc"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="edit-task-status" className="mb-1 block text-xs font-medium text-slate-700">
                  Status
                </label>
                <select
                  id="edit-task-status"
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
                <label htmlFor="edit-task-due" className="mb-1 block text-xs font-medium text-slate-700">
                  Due Date
                </label>
                <input
                  id="edit-task-due"
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
                />
              </div>
            </div>

            {/* Assignees */}
            <div>
              <span className="mb-2 block text-xs font-medium text-slate-700">Assigned Members</span>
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

            <div className="flex items-center justify-between border-t border-slate-100 pt-4">
              {confirmDelete ? (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-red-600">Delete this task?</span>
                  <button
                    type="button"
                    onClick={() => deleteMut.mutate()}
                    disabled={deleteMut.isPending}
                    className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                  >
                    Confirm Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="rounded-lg px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-100"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete Task
                </button>
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={updateMut.isPending}
                  className="rounded-xl bg-[#1a84ff] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0f6fe6] disabled:opacity-60"
                >
                  {updateMut.isPending ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </div>
          </form>

          {/* Subtasks Section */}
          <div className="border-t border-slate-100 pt-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Subtasks ({detail.subtaskCompleted}/{detail.subtaskTotal})
              </h2>
            </div>

            <ul className="space-y-2">
              {detail.subtasks.map((sub) => (
                <li
                  key={sub.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2"
                >
                  <button
                    type="button"
                    onClick={() => toggleSubtaskMut.mutate(sub.id)}
                    className="flex flex-1 items-center gap-2.5 text-left text-sm"
                  >
                    <span
                      className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded border transition ${
                        sub.isCompleted
                          ? 'border-[#1a84ff] bg-[#1a84ff] text-white'
                          : 'border-slate-300 bg-white'
                      }`}
                    >
                      {sub.isCompleted && <Check className="h-3 w-3" />}
                    </span>
                    <span className={sub.isCompleted ? 'text-slate-400 line-through' : 'text-slate-800'}>
                      {sub.title}
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove subtask ${sub.title}`}
                    onClick={() => deleteSubtaskMut.mutate(sub.id)}
                    className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>

            <form onSubmit={handleAddSubtask} className="mt-3 flex gap-2">
              <input
                type="text"
                value={newSubtask}
                onChange={(e) => setNewSubtask(e.target.value)}
                placeholder="Add a checklist item..."
                className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900"
              />
              <button
                type="submit"
                disabled={addSubtaskMut.isPending}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
            </form>
          </div>

          {/* Comments Section */}
          <div className="border-t border-slate-100 pt-5">
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
              Comments ({detail.comments.length})
            </h2>
            <div className="space-y-3">
              {detail.comments.map((c) => (
                <div key={c.id} className="flex items-start gap-2.5">
                  <Avatar name={c.fullName} color={c.avatarColor} size="xs" />
                  <div className="flex-1 rounded-xl bg-slate-50 px-3 py-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-800">{c.fullName}</span>
                      <span className="text-[10px] text-slate-400">
                        {new Date(c.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600">{c.body}</p>
                  </div>
                </div>
              ))}
            </div>

            <form onSubmit={handleAddComment} className="mt-3 flex gap-2">
              <input
                type="text"
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
                placeholder="Write a comment..."
                className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900"
              />
              <button
                type="submit"
                disabled={commentMut.isPending}
                className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800"
              >
                <Send className="h-3.5 w-3.5" />
                Send
              </button>
            </form>
          </div>
        </div>
      )}
    </Dialog>
  )
}
