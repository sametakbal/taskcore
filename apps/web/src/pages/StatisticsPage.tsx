import { useQuery } from '@tanstack/react-query'
import { CheckCircle2, Clock, FolderKanban, ListChecks } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { api } from '../api/client'

export function StatisticsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['stats'],
    queryFn: api.getStats,
  })

  if (isLoading || !data) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-2xl bg-slate-100" />
          ))}
        </div>
        <div className="h-72 animate-pulse rounded-2xl bg-slate-100" />
      </div>
    )
  }

  const kpis = [
    {
      label: 'Active Projects',
      value: data.summary.totalProjects,
      icon: FolderKanban,
      color: 'text-[#1a84ff] bg-blue-50',
    },
    {
      label: 'Total Tasks',
      value: data.summary.totalTasks,
      icon: ListChecks,
      color: 'text-indigo-600 bg-indigo-50',
    },
    {
      label: 'In Progress',
      value: data.summary.inProgress,
      icon: Clock,
      color: 'text-amber-600 bg-amber-50',
    },
    {
      label: 'Completed',
      value: data.summary.completedTasks,
      icon: CheckCircle2,
      color: 'text-emerald-600 bg-emerald-50',
    },
  ]

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold tracking-tight text-slate-900">Statistics & Progress</h2>
        <p className="mt-1 text-xs text-slate-500">
          Completion progress across your workspaces and tasks finished in the past 7 days.
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon
          return (
            <div
              key={kpi.label}
              className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs"
            >
              <div>
                <div className="text-xs font-medium text-slate-500">{kpi.label}</div>
                <div className="mt-1 text-2xl font-bold tabular-nums text-slate-900">
                  {kpi.value}
                </div>
              </div>
              <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${kpi.color}`}>
                <Icon className="h-5 w-5" />
              </div>
            </div>
          )
        })}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Project Completion Progress */}
        <section className="rounded-2xl border border-slate-200/80 bg-white p-5">
          <h3 className="text-sm font-semibold text-slate-900">Project Progress</h3>
          <p className="mt-0.5 text-xs text-slate-500">Percentage of completed tasks per project</p>

          <div className="mt-5 space-y-4">
            {data.projects.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-400">No projects yet.</p>
            ) : (
              data.projects.map((p) => (
                <div key={p.id}>
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2 font-medium text-slate-800">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: p.workspaceColor }}
                      />
                      <span>{p.title}</span>
                      <span className="text-[11px] font-normal text-slate-400">
                        ({p.workspaceName})
                      </span>
                    </div>
                    <span className="font-semibold tabular-nums text-slate-700">
                      {p.percentage}% ({p.completedTasks}/{p.totalTasks})
                    </span>
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-[#1a84ff] transition-all"
                      style={{ width: `${p.percentage}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Weekly Completed Chart */}
        <section className="rounded-2xl border border-slate-200/80 bg-white p-5">
          <h3 className="text-sm font-semibold text-slate-900">Completed Tasks (Last 7 Days)</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Daily completions across your active workspaces
          </p>

          <div className="mt-5 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.weekly}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis
                  dataKey="day"
                  tickFormatter={(v: string) => v.slice(5)}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: '#f8fafc' }}
                  contentStyle={{
                    borderRadius: 12,
                    border: '1px solid #e2e8f0',
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="count" name="Completed" fill="#1a84ff" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>
    </div>
  )
}
