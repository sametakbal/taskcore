import { useQuery } from '@tanstack/react-query'
import { Calendar, FolderKanban } from 'lucide-react'
import { api } from '../api/client'
import { BOARD_COLUMNS } from '../components/board/KanbanColumn'

export function MyTasksPage({ searchQuery }: { searchQuery: string }) {
  const { data: tasks = [], isLoading } = useQuery({
    queryKey: ['my-tasks'],
    queryFn: api.listMyTasks,
  })

  const q = searchQuery.trim().toLowerCase()
  const filtered = q
    ? tasks.filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          t.projectTitle.toLowerCase().includes(q) ||
          t.workspaceName.toLowerCase().includes(q),
      )
    : tasks

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold tracking-tight text-slate-900">My Tasks</h2>
        <p className="mt-1 text-xs text-slate-500">
          All tasks assigned to you or created by you across every workspace.
        </p>
      </div>

      {isLoading ? (
        <div className="h-48 animate-pulse rounded-2xl bg-slate-100" />
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 py-16 text-center text-xs text-slate-500">
          No tasks assigned to you yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {filtered.map((t) => {
            const col = BOARD_COLUMNS.find((c) => c.id === t.status)
            return (
              <div
                key={t.id}
                className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900">{t.title}</h3>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${col?.badgeClass ?? 'bg-slate-200'}`}
                  >
                    {col?.title ?? t.status}
                  </span>
                </div>
                {t.description && (
                  <p className="mt-1.5 line-clamp-2 text-xs text-slate-500">{t.description}</p>
                )}
                <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-[11px] text-slate-500">
                  <span className="inline-flex items-center gap-1.5">
                    <FolderKanban className="h-3.5 w-3.5 text-slate-400" />
                    {t.workspaceName} / {t.projectTitle}
                  </span>
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Calendar className="h-3.5 w-3.5 text-slate-400" />
                    {t.dueDate ?? 'No due date'}
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
