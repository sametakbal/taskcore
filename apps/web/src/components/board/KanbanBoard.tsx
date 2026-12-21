import { useState } from 'react'
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCorners,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import type { Task, TaskStatus } from '../../types/api'
import { BOARD_COLUMNS, KanbanColumn } from './KanbanColumn'
import { TaskCard } from './TaskCard'

interface KanbanBoardProps {
  tasks: Task[]
  onMoveTask: (taskId: string, status: TaskStatus, position: number) => void
  onAddNew: (status: TaskStatus) => void
  onOpenTask: (task: Task) => void
}

export function KanbanBoard({
  tasks,
  onMoveTask,
  onAddNew,
  onOpenTask,
}: KanbanBoardProps) {
  const [activeTask, setActiveTask] = useState<Task | null>(null)

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
  )

  const handleDragStart = (event: DragStartEvent) => {
    const task = tasks.find((t) => t.id === event.active.id)
    if (task) setActiveTask(task)
  }

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    setActiveTask(null)
    if (!over) return

    const dragged = tasks.find((t) => t.id === active.id)
    if (!dragged) return

    const overData = over.data.current as { type?: string; status?: TaskStatus; task?: Task } | undefined
    let targetStatus: TaskStatus = dragged.status
    let targetPosition = dragged.position

    if (overData?.type === 'column' && overData.status) {
      targetStatus = overData.status
      targetPosition = tasks.filter((t) => t.status === targetStatus && t.id !== dragged.id).length
    } else if (overData?.type === 'task' && overData.task) {
      targetStatus = overData.task.status
      targetPosition = overData.task.position
    } else if (BOARD_COLUMNS.some((c) => c.id === over.id)) {
      targetStatus = over.id as TaskStatus
      targetPosition = tasks.filter((t) => t.status === targetStatus && t.id !== dragged.id).length
    }

    if (targetStatus !== dragged.status || targetPosition !== dragged.position) {
      onMoveTask(dragged.id, targetStatus, targetPosition)
    }
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
    >
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {BOARD_COLUMNS.map((col) => {
          const colTasks = tasks
            .filter((t) => t.status === col.id)
            .sort((a, b) => a.position - b.position)
          return (
            <KanbanColumn
              key={col.id}
              column={col}
              tasks={colTasks}
              onAddNew={onAddNew}
              onOpenTask={onOpenTask}
            />
          )
        })}
      </div>

      <DragOverlay>
        {activeTask ? <TaskCard task={activeTask} onOpen={() => {}} isOverlay /> : null}
      </DragOverlay>
    </DndContext>
  )
}
