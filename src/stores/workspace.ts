import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'
import { useAuth } from '@/app/AuthContext'
import { accountStorageScope } from '@/services/auth'
import { config } from '@/app/config'
import { persist } from 'zustand/middleware'
import { defaultSettings, type Settings } from '@/types/content'

type Workspace = {
  theme: 'light' | 'dark'
  name: string
  goal: number
  linkedinLimit: number
  collapsed: boolean
  reminder: string
  preferredPlatforms: string[]
  descriptionStyle: 'normal' | 'human'
  contentDefaults: Settings
}
type State = Workspace & { update: (values: Partial<Workspace>) => void }
function createWorkspaceStore(name: string) {
  return createStore<State>()(
    persist(
      (set) => ({
        theme: 'light',
        name: 'Alex Morgan',
        goal: 5,
        linkedinLimit: 3000,
        collapsed: false,
        reminder: '',
        preferredPlatforms: [
          'linkedin',
          'reddit',
          'blog',
          'facebook',
          'instagram',
          'youtube-shorts',
        ],
        descriptionStyle: 'normal',
        contentDefaults: { ...defaultSettings },
        update: (values) => set(values),
      }),
      { name },
    ),
  )
}

const key = 'contentstudio.workspace.v1'
const stores = new Map<string, ReturnType<typeof createWorkspaceStore>>()
const selectWorkspace = (state: State) => state

export function useWorkspace<T = State>(selector?: (state: State) => T): T {
  const { session } = useAuth()
  const storageKey = config.mock
    ? key
    : key + '.' + (session ? accountStorageScope(session) : 'signed-out')
  let store = stores.get(storageKey)
  if (!store) {
    store = createWorkspaceStore(storageKey)
    stores.set(storageKey, store)
  }
  return useStore(store, selector ?? (selectWorkspace as (state: State) => T))
}
