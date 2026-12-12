import { sampleData } from '@/mocks/seed'
import type { SupportSubmission } from '@/services/api/contracts'
import type { Account, Draft, PostTask, Publication } from '@/types/content'

export type Database = {
  accounts: Account[]
  drafts: Draft[]
  history: Publication[]
  postTasks: PostTask[]
  submissions: SupportSubmission[]
}
export type StoragePort = Pick<Storage, 'getItem' | 'setItem'>
const key = 'contentstudio.database.v1'
const sampleTaskIds = new Set(['idea-0', 'idea-1'])

export function createRepository(storage: StoragePort) {
  const signal = new EventTarget()
  function save(data: Database) {
    storage.setItem(key, JSON.stringify(data))
    signal.dispatchEvent(new Event('change'))
    return data
  }
  function read(): Database {
    try {
      const value = storage.getItem(key)
      if (value) {
        const { accounts, drafts, history, postTasks, submissions } = JSON.parse(value) as Partial<Database>
        return {
          accounts: accounts ?? [],
          drafts: drafts ?? [],
          history: history ?? [],
          postTasks: postTasks?.filter((task) => !sampleTaskIds.has(task.id)) ?? [],
          submissions: submissions ?? [],
        }
      }
    } catch {
      /* Recover from an invalid stored snapshot. */
    }
    const initial = sampleData()
    storage.setItem(key, JSON.stringify(initial))
    return initial
  }
  return {
    read,
    save,
    subscribe(listener: () => void) {
      signal.addEventListener('change', listener)
      return () => signal.removeEventListener('change', listener)
    },
  }
}
export function memoryStorage(): StoragePort {
  const storage = new Map<string, string>()
  return {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => {
      storage.set(key, value)
    },
  }
}
