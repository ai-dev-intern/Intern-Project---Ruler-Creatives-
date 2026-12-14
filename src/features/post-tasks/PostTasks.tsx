import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ArrowUpRight, BookOpen, CalendarDays, Lightbulb, Pencil, Plus, Rocket, Sparkles, Trash2, Users } from 'lucide-react'
import { Empty, Field, PageHeader } from '@/components/shared/ui'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { useAuth } from '@/app/AuthContext'
import { repository } from '@/services'
import { notify, notifyError } from '@/stores/notifications'
import type { IdeaCategory, PostTask } from '@/types/content'
import './PostTasks.css'

const filters = ['Open', 'Completed', 'All'] as const
const categories: IdeaCategory[] = ['Tips & learning', 'Behind the scenes', 'Product updates', 'Community', 'Other']
const categoryIcons = [Lightbulb, BookOpen, Rocket, Users, Sparkles]
const categoryStyles = ['learning', 'behind', 'product', 'community', 'other']
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' })

function todayDate() {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

export default function PostTasks({ embedded = false }: { embedded?: boolean }) {
  const { session } = useAuth()
  const [query, setQuery] = useSearchParams()
  const [tasks, setTasks] = useState(() => repository.read().postTasks)
  const [filter, setFilter] = useState<(typeof filters)[number]>('Open')
  const [categoryFilter, setCategoryFilter] = useState<IdeaCategory | 'All categories'>('All categories')
  const [editing, setEditing] = useState<PostTask>()
  const [removing, setRemoving] = useState<PostTask>()
  const [error, setError] = useState<{ field: 'topic' | 'dueDate'; message: string }>()
  const completed = tasks.filter((task) => task.completed).length
  const visible = tasks.filter(
    (task) =>
      (filter === 'All' || task.completed === (filter === 'Completed')) &&
      (categoryFilter === 'All categories' || (task.category ?? 'Other') === categoryFilter),
  )
  const formOpen = !!editing || query.has('new')

  function updateTasks(update: (current: PostTask[]) => PostTask[]) {
    const data = repository.read()
    const postTasks = update(data.postTasks)
    repository.save({ ...data, postTasks })
    setTasks(postTasks)
  }

  function closeForm() {
    setEditing(undefined)
    setError(undefined)
    if (query.has('new')) setQuery({}, { replace: true })
  }

  function saveTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const text = String(form.get('topic')).trim()
    if (!text) {
      setError({ field: 'topic', message: 'Enter a post topic.' })
      return
    }
    const dueDate = String(form.get('dueDate'))
    if (dueDate && dueDate < todayDate()) {
      setError({ field: 'dueDate', message: 'Choose today or a future due date.' })
      return
    }
    const details = {
      text,
      notes: String(form.get('notes')).trim() || undefined,
      dueDate: dueDate || undefined,
      category: String(form.get('category')) as IdeaCategory,
    }
    try {
      if (editing) {
        updateTasks((current) => {
          const task = current.find((item) => item.id === editing.id)
          if (!task || task.completed) {
            throw new Error('This task is no longer open for editing.')
          }
          return current.map((item) => (item.id === task.id ? { ...item, ...details } : item))
        })
      } else {
        const task = { id: crypto.randomUUID(), ...details, completed: false }
        updateTasks((current) => [task, ...current])
        setFilter('Open')
        setCategoryFilter('All categories')
      }
      notify(editing ? 'Idea updated.' : 'Idea saved.')
      closeForm()
    } catch (error) {
      notifyError(error)
    }
  }

  return (
    <div className="flow" data-idea-workspace={session?.workspaceRole ?? 'developer'}>
      <PageHeader
          title={embedded ? 'To do' : 'Idea Bank'}
          description={embedded ? 'Track the ideas you want to turn into posts.' : 'Keep promising topics close, then turn one into a post when you are ready.'}
        >
          <Button onClick={() => setQuery({ new: '1' })}>
            <Plus size={17} /> {embedded ? 'Add a task' : 'Save an idea'}
          </Button>
        </PageHeader>

      <section className="idea-bank" aria-labelledby="post-task-heading">
        <div className="post-task-header">
          <span className="idea-bank-mark" aria-hidden="true">
            <Lightbulb size={21} />
          </span>
          <div className="post-task-progress">
            <span className="idea-bank-kicker">THE IDEA BOARD</span>
            <h2 id="post-task-heading">To do</h2>
            <p aria-live="polite">
              {tasks.length - completed} ideas to explore <span aria-hidden="true">·</span> {completed} completed
            </p>
          </div>
          <span className="idea-board-count" aria-label={`${visible.length} ideas shown`}>
            {String(visible.length).padStart(2, '0')} <span>IDEAS</span>
          </span>
        </div>
        <div className="idea-bank-toolbar">
          <div className="post-task-filters" role="group" aria-label="Filter by status">
            {filters.map((item) => (
              <button
                key={item}
                type="button"
                aria-pressed={filter === item}
                onClick={() => setFilter(item)}
              >
                {item}
              </button>
            ))}
          </div>
          <label className="idea-category-filter">
            <span>Category</span>
            <select
              value={categoryFilter}
              onChange={(event) =>
                setCategoryFilter(event.target.value as IdeaCategory | 'All categories')
              }
            >
              <option>All categories</option>
              {categories.map((category) => (
                <option key={category}>{category}</option>
              ))}
            </select>
          </label>
        </div>
        {visible.length ? (
          <ul className="idea-card-grid">
            {visible.map((task) => {
              const category = task.category ?? 'Other'
              const categoryIndex = categories.indexOf(category)
              const Icon = categoryIcons[categoryIndex] ?? Sparkles
              return (
                <li
                  key={task.id}
                  className={`idea-card idea-card-${categoryStyles[categoryIndex] ?? 'other'}${task.completed ? ' is-completed' : ''}`}
                >
                  <div className="idea-card-top">
                    <span className="idea-card-icon" aria-hidden="true">
                      <Icon size={19} />
                    </span>
                    <span className="idea-category-label">{category}</span>
                    <input
                      type="checkbox"
                      checked={task.completed}
                      aria-label={`Mark ${task.text} as ${task.completed ? 'open' : 'complete'}`}
                      onChange={(event) => {
                        const completed = event.target.checked
                        try {
                          updateTasks((current) =>
                            current.map((item) =>
                              item.id === task.id ? { ...item, completed } : item,
                            ),
                          )
                          notify(completed ? 'Idea completed.' : 'Idea reopened.')
                        } catch (error) {
                          notifyError(error)
                        }
                      }}
                    />
                  </div>
                  <div className="post-task-content">
                    <h3 className={task.completed ? 'post-task-done' : undefined}>{task.text}</h3>
                    <p className={task.notes ? undefined : 'idea-card-placeholder'}>{task.notes || 'A fresh idea, ready for a few more details.'}</p>
                    {task.dueDate && (
                      <time dateTime={task.dueDate}>
                        <CalendarDays size={14} /> Due {dateFormat.format(new Date(task.dueDate))}
                      </time>
                    )}
                  </div>
                  <div className="post-task-actions">
                    <Button size="sm" asChild>
                      <Link to={'/create?task=' + encodeURIComponent(task.id)}>
                        Start a draft <ArrowUpRight size={14} />
                      </Link>
                    </Button>
                    {!task.completed && (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Edit ${task.text}`}
                        onClick={() => setEditing(task)}
                      >
                        <Pencil size={16} />
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Delete ${task.text}`}
                      onClick={() => setRemoving(task)}
                    >
                      <Trash2 size={16} />
                    </Button>
                  </div>
                </li>
              )
            })}
          </ul>
        ) : (
          <Empty
            title={filter === 'Completed' ? 'No completed ideas' : 'No ideas here yet'}
            description={
              filter === 'Completed'
                ? 'Ideas appear here when you mark them complete.'
                : 'Save a topic and turn it into a post.'
            }
            route={tasks.length === 0 ? undefined : '/to-do?new=1'}
            action={tasks.length === 0 ? undefined : 'Save an idea'}
          />
        )}
      </section>

      <Dialog
        open={formOpen}
        onOpenChange={(open) => {
          if (!open) closeForm()
        }}
        title={editing ? 'Edit idea' : 'Save an idea'}
        description="Capture a topic and any details you want to carry into a draft."
      >
        {formOpen && (
          <form key={editing?.id ?? 'new'} className="form-stack" onSubmit={saveTask}>
            <Field label="Post topic">
              <input
                name="topic"
                defaultValue={editing?.text}
                required
                maxLength={800}
                aria-invalid={error?.field === 'topic'}
                aria-describedby={error?.field === 'topic' ? 'post-task-error' : undefined}
              />
            </Field>
            <Field label="Category">
              <select name="category" defaultValue={editing?.category ?? 'Other'}>
                {categories.map((category) => <option key={category}>{category}</option>)}
              </select>
            </Field>
            <Field label="Notes (optional)">
              <textarea name="notes" rows={4} maxLength={2000} defaultValue={editing?.notes} />
            </Field>
            <Field label="Due date (optional)">
              <input
                type="date"
                name="dueDate"
                min={todayDate()}
                defaultValue={editing?.dueDate}
                aria-invalid={error?.field === 'dueDate'}
                aria-describedby={error?.field === 'dueDate' ? 'post-task-error' : undefined}
              />
            </Field>
            {error && (
              <small id="post-task-error" className="text-danger" role="alert">
                {error.message}
              </small>
            )}
            <div className="dialog-actions idea-dialog-actions">
              <Button type="button" variant="outline" onClick={closeForm}>
                Cancel
              </Button>
              <Button type="submit">{editing ? 'Save changes' : 'Save idea'}</Button>
            </div>
          </form>
        )}
      </Dialog>
      <Dialog
        open={!!removing}
        onOpenChange={(open) => {
          if (!open) setRemoving(undefined)
        }}
        title="Delete this idea?"
        description={removing?.text ?? ''}
      >
        <div className="dialog-actions idea-dialog-actions">
          <Button variant="outline" onClick={() => setRemoving(undefined)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              try {
                updateTasks((current) => current.filter((task) => task.id !== removing?.id))
                setRemoving(undefined)
                notify('Task deleted.')
              } catch (error) {
                notifyError(error)
              }
            }}
          >
            Delete task
          </Button>
        </div>
      </Dialog>
    </div>
  )
}
