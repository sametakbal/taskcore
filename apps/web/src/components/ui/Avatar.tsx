interface AvatarProps {
  name: string
  color?: string
  size?: 'xs' | 'sm' | 'md' | 'lg'
  online?: boolean
}

function getInitials(name: string) {
  const parts = name.trim().split(/\s+/)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

const sizeMap = {
  xs: 'h-6 w-6 text-[10px]',
  sm: 'h-7 w-7 text-[11px]',
  md: 'h-8 w-8 text-xs',
  lg: 'h-10 w-10 text-sm',
}

export function Avatar({ name, color = '#6366f1', size = 'sm', online }: AvatarProps) {
  return (
    <span className="relative inline-flex shrink-0">
      <span
        title={name}
        style={{ backgroundColor: color }}
        className={`${sizeMap[size]} inline-flex items-center justify-center rounded-full font-semibold text-white ring-2 ring-white`}
      >
        {getInitials(name || 'U')}
      </span>
      {online && (
        <span className="absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white" />
      )}
    </span>
  )
}

export function AvatarStack({
  users,
  max = 3,
}: {
  users: { id: string; fullName: string; avatarColor: string }[]
  max?: number
}) {
  const visible = users.slice(0, max)
  const extra = users.length - visible.length

  if (users.length === 0) {
    return <span className="text-[11px] text-slate-400">Unassigned</span>
  }

  return (
    <div className="flex items-center -space-x-1.5">
      {visible.map((u) => (
        <Avatar key={u.id} name={u.fullName} color={u.avatarColor} size="xs" />
      ))}
      {extra > 0 && (
        <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-slate-100 text-[10px] font-semibold text-slate-600 ring-2 ring-white">
          +{extra}
        </span>
      )}
    </div>
  )
}
