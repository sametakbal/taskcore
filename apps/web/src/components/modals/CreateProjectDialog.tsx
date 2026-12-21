import { useEffect, useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '../../api/client'
import type { Project } from '../../types/api'
import { Dialog } from '../ui/Dialog'

interface CreateProjectDialogProps {
  open: boolean
  workspaceId: string
  editingProject?: Project | null
  onClose: () => void
  onSaved?: (project: Project) => void
}

export function CreateProjectDialog({
  open,
  workspaceId,
  editingProject,
  onClose,
  onSaved,
}: CreateProjectDialogProps) {
  const qc = useQueryClient()
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [goalDate, setGoalDate] = useState('')

  useEffect(() => {
    if (open) {
      setTitle(editingProject?.title ?? '')
      setDescription(editingProject?.description ?? '')
      setGoalDate(editingProject?.goalDate ?? '')
    }
  }, [open, editingProject])

  const saveMut = useMutation({
    mutationFn: () =>
      editingProject
        ? api.updateProject(editingProject.id, {
            title: title.trim(),
            description: description.trim(),
            goalDate: goalDate || null,
          })
        : api.createProject(workspaceId, {
            title: title.trim(),
            description: description.trim(),
            goalDate: goalDate || null,
          }),
    onSuccess: (proj) => {
      void qc.invalidateQueries({ queryKey: ['projects', workspaceId] })
      void qc.invalidateQueries({ queryKey: ['stats'] })
      onSaved?.(proj)
      onClose()
    },
  })

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return
    saveMut.mutate()
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={editingProject ? 'Edit Project' : 'New Project'}
      subtitle="Set the project name, summary, and target completion date"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="proj-title" className="mb-1 block text-xs font-medium text-slate-700">
            Project Title <span aria-hidden="true" className="text-red-500">*</span>
          </label>
          <input
            id="proj-title"
            name="title"
            type="text"
            required
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Q3 Design System Refresh"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
          />
        </div>

        <div>
          <label htmlFor="proj-desc" className="mb-1 block text-xs font-medium text-slate-700">
            Description
          </label>
          <textarea
            id="proj-desc"
            name="description"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Manage projects by assigning owners, setting timelines, and tracking progress."
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
          />
        </div>

        <div>
          <label htmlFor="proj-goal" className="mb-1 block text-xs font-medium text-slate-700">
            Target Goal Date
          </label>
          <input
            id="proj-goal"
            name="goalDate"
            type="date"
            value={goalDate}
            onChange={(e) => setGoalDate(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
          />
        </div>

        {saveMut.error && (
          <p role="alert" className="text-xs text-red-600">
            {saveMut.error.message}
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
            disabled={saveMut.isPending}
            className="rounded-xl bg-[#1a84ff] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0f6fe6] disabled:opacity-60"
          >
            {saveMut.isPending ? 'Saving...' : editingProject ? 'Save Project' : 'Create Project'}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
