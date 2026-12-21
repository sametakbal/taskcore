import { useDroppable } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { MoreHorizontal, Plus } from 'lucide-react'
import type { Task, TaskStatus } from '../../types/api'
import { TaskCard } from './TaskCard'

export interface ColumnDef {
  id: TaskStatus
  title: string
  badgeClass: string
}

export const BOARD_COLUMNS: ColumnDef[] = [
  { id: 'todo', title: 'To Do', badgeClass: 'bg-zinc-900 text-white' },
  { id: 'in_progress', title: 'In Progress', badgeClass: 'bg-amber-400 text-white' },
  { id: 'review', title: 'Review', badgeClass: 'bg-indigo-500 text-white' },
  { id: 'completed', title: 'Completed', badgeClass: 'bg-emerald-500 text-white' },
]

interface KanbanColumnProps {
  column: ColumnDef
  tasks: Task[]
  onAddNew: (status: TaskStatus) => void
  onOpenTask: (task: Task) => void
}

export function KanbanColumn({
  column,
  tasks,
  onAddNew,
  onOpenTask,
}: KanbanColumnProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: column.id,
    data: { type: 'column', status: column.id },
  })

  return (
    <section
      aria-label={column.title}
      className={`flex min-w-[265px] flex-1 flex-col rounded-2xl p-2 transition-colors ${
        isOver ? 'bg-blue-50/70 ring-2 ring-[#1a84ff]/30' : 'bg-[#f8f9fb]'
      }`}
    >
      {/* Column Header */}
      <header className="mb-3 flex items-center justify-between px-1.5 pt-1">
        <div className="flex items-center gap-2">
          <h2 className="text-[13px] font-semibold text-slate-800">{column.title}</h2>
          <span
            className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold tabular-nums ${column.badgeClass}`}
          >
            {tasks.length}
          </span>
        </div>
        <button
          type="button"
          onClick={() => onAddNew(column.id)}
          aria-label={`Add task to ${column.title}`}
          className="rounded-md p-1 text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-600"
        >
          <MoreHorizontal className="h-4 w-4" />
        </button>
      </header>

      {/* Cards Drop Area */}
      <div ref={setNodeRef} className="flex min-h-[120px] flex-1 flex-col gap-3">
        <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
          {tasks.map((task) => (
            <TaskCard key={task.id} task={task} onOpen={onOpenTask} />
          ))}
        </SortableContext>

        <button
          type="button"
          onClick={() => onAddNew(column.id)}
          className="mt-0.5 flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-200 bg-white/60 py-2.5 text-xs font-medium text-slate-500 transition hover:border-slate-300 hover:bg-white hover:text-slate-800"
        >
          <Plus className="h-3.5 w-3.5" />
          Add New
        </button>
      </div>
    </section>
  )
}
