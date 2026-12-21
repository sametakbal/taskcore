import { useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '../../api/client'
import type { Workspace } from '../../types/api'
import { Dialog } from '../ui/Dialog'

const COLORS = ['#2563eb', '#10b981', '#8b5cf6', '#f59e0b', '#ec4899', '#0ea5e9']

interface CreateWorkspaceDialogProps {
  open: boolean
  onClose: () => void
  onCreated?: (ws: Workspace) => void
}

export function CreateWorkspaceDialog({ open, onClose, onCreated }: CreateWorkspaceDialogProps) {
  const qc = useQueryClient()
  const [name, setName] = useState('')
  const [color, setColor] = useState(COLORS[0])
  const [isPrivate, setIsPrivate] = useState(false)

  const createMut = useMutation({
    mutationFn: () => api.createWorkspace({ name: name.trim(), color, isPrivate }),
    onSuccess: (ws) => {
      setName('')
      setIsPrivate(false)
      void qc.invalidateQueries({ queryKey: ['workspaces'] })
      onCreated?.(ws)
      onClose()
    },
  })

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    createMut.mutate()
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Create New Space"
      subtitle="Organize projects and teammates into a dedicated workspace"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="ws-name" className="mb-1 block text-xs font-medium text-slate-700">
            Space Name <span aria-hidden="true" className="text-red-500">*</span>
          </label>
          <input
            id="ws-name"
            name="name"
            type="text"
            required
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., Design Team"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
          />
        </div>

        <div>
          <span className="mb-2 block text-xs font-medium text-slate-700">Accent Color</span>
          <div className="flex items-center gap-2.5">
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Select color ${c}`}
                onClick={() => setColor(c)}
                style={{ backgroundColor: c }}
                className={`h-7 w-7 rounded-lg transition ${
                  color === c ? 'ring-2 ring-slate-900 ring-offset-2' : 'opacity-80 hover:opacity-100'
                }`}
              />
            ))}
          </div>
        </div>

        <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 px-3 py-2.5">
          <input
            type="checkbox"
            checked={isPrivate}
            onChange={(e) => setIsPrivate(e.target.checked)}
            className="h-4 w-4 rounded accent-[#1a84ff]"
          />
          <div>
            <div className="text-xs font-medium text-slate-800">Private Space</div>
            <div className="text-[11px] text-slate-500">Only invited members can view projects inside</div>
          </div>
        </label>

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
            {createMut.isPending ? 'Creating...' : 'Create Space'}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
