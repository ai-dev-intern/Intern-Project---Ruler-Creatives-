import { useEffect, useRef, useState } from 'react'
import '@/features/dashboard/BusinessOverview.css'
import { NavLink, Link, Outlet, useLocation, useNavigate } from 'react-router'
import {
  Activity,
  ArrowDownLeft,
  ArrowRight,
  Building2,
  CalendarDays,
  CircleHelp,
  ChevronDown,
  Command,
  FileText,
  Flag,
  History,
  Inbox,
  Lightbulb,
  LayoutDashboard,
  LogOut,
  Menu,
  Mail,
  MessageSquare,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plug,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  SquareTerminal,
  Sun,
  Scale,
  X,
} from 'lucide-react'
import { config } from '@/app/config'
import { useWorkspace } from '@/stores/workspace'
import { useDeveloper } from '@/stores/developer'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Toasts } from '@/components/shared/ui'
import { useAuth } from '@/app/AuthContext'
import { auth, workspaceDisplayName } from '@/services/auth'
import { notifyError } from '@/stores/notifications'
import { NavigationGuide } from './NavigationGuide'

const groups = [
  {
    name: 'Workspace',
    items: [
      { path: '/', label: 'Home', icon: LayoutDashboard },
      { path: '/create', label: 'Create Post', icon: FileText },
      { path: '/studio', label: 'Smart Studio', icon: Sparkles },
      { path: '/drafts', label: 'Drafts', icon: FileText },
      { path: '/calendar', label: 'Calendar', icon: CalendarDays },
    ],
  },
  {
    name: 'Manage',
    items: [
      { path: '/history', label: 'Publishing History', icon: History },
      { path: '/integrations', label: 'Connected Platforms', icon: Plug },
      { path: '/to-do', label: 'Idea Bank', icon: Lightbulb },
      { path: '/analytics', label: 'Analytics', icon: Activity },
    ],
  },
  {
    name: 'Preferences',
    items: [
      { path: '/settings', label: 'Settings', icon: Settings },
      { path: '/developer', label: 'Developer Tools', icon: SquareTerminal },
    ],
  },
  {
    name: 'Information',
    items: [
      { path: '/about-us', label: 'About Us', icon: Building2 },
      { path: '/contact-us', label: 'Contact Us', icon: Mail },
      { path: '/help', label: 'Help', icon: CircleHelp },
      { path: '/terms-and-conditions', label: 'Terms and Conditions', icon: Scale },
      { path: '/privacy-policy', label: 'Privacy Policy', icon: ShieldCheck },
      { path: '/feedback', label: 'Feedback', icon: MessageSquare },
      { path: '/complaint', label: 'Raise a Complaint', icon: Flag },
      { path: '/feedback-inbox', label: 'Feedback Inbox', icon: Inbox },
    ],
  },
]

const footerLinks = [
  { path: '/about-us', label: 'About Us' },
  { path: '/contact-us', label: 'Contact Us' },
  { path: '/help', label: 'Help' },
  { path: '/terms-and-conditions', label: 'Terms and Conditions' },
  { path: '/privacy-policy', label: 'Privacy Policy' },
  { path: '/feedback', label: 'Feedback' },
  { path: '/complaint', label: 'Raise a Complaint' },
]
export default function AppLayout() {
  const { theme, name, collapsed, update } = useWorkspace()
  const scheduling = useDeveloper((state) => state.flags.scheduling)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [signOutOpen, setSignOutOpen] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const cancelSignOut = useRef<HTMLButtonElement>(null)
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { session } = useAuth()
  const businessLight = session?.workspaceRole === 'business'
  async function confirmSignOut() {
    if (signingOut) return
    setSigningOut(true)
    try {
      await auth.signOut()
      setSignOutOpen(false)
    } catch (error) {
      notifyError(error)
    } finally {
      setSigningOut(false)
    }
  }
  const menu = groups.map((group) => ({
    ...group,
    items: group.items.filter(
      ({ path }) =>
        (path !== '/developer' || config.devtools) && (path !== '/calendar' || scheduling),
    ).map((item) => {
      if (businessLight && item.path === '/') return { ...item, label: 'Overview' }
      if (businessLight && item.path === '/integrations') return { ...item, label: 'Social accounts' }
      return item
    }),
  }))
  const entries = menu.flatMap((group) => group.items)
  const label = entries.find(({ path }) => path === pathname)?.label
  const profileName =
    workspaceDisplayName(session?.user, session?.workspaceRole) ??
    (session?.workspaceRole === 'business' ? 'Signed-in user' : name)
  const initials = profileName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join('')
    .toUpperCase()
  function toggleSearch(open: boolean) {
    setSearchOpen(open)
    setSearch('')
  }
  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (document.querySelector('[role="dialog"]')) return
      if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setSearchOpen(true)
      }
      // Option can change the character reported by event.key on macOS.
      if (
        event.altKey &&
        event.shiftKey &&
        !event.ctrlKey &&
        !event.metaKey &&
        (event.code === 'KeyN' || (!event.code && event.key.toLowerCase() === 'n'))
      ) {
        event.preventDefault()
        void navigate('/create')
      }
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [navigate])
  return (
    <div
      className={'app-shell' + (collapsed ? ' collapsed' : '')}
      data-business-light={businessLight || undefined}
      data-workspace-role={session?.workspaceRole}
    >
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>
      {mobileOpen && (
        <button
          className="mobile-scrim"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation"
        />
      )}
      <aside className={'sidebar' + (mobileOpen ? ' sidebar-open' : '')}>
        <div className="brand-row">
          <Link
            to="/"
            className="brand"
            onClick={() => setMobileOpen(false)}
            aria-label={config.name + ' home'}
          >
            <span className="brand-mark">
              <Sparkles size={20} fill="currentColor" strokeWidth={1.4} />
            </span>
            <span className="side-text">{config.name}</span>
          </Link>
          <Button
            size="icon"
            variant="ghost"
            className="collapse-toggle"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            onClick={() => update({ collapsed: !collapsed })}
          >
            {collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
          </Button>
          <Button
            size="icon"
            variant="ghost"
            className="mobile-close"
            aria-label="Close menu"
            onClick={() => setMobileOpen(false)}
          >
            <X size={18} />
          </Button>
        </div>
        <nav aria-label="Main navigation" className="sidebar-nav">
          {menu.map((group) => (
            <div className="nav-group" data-guide-group={group.name} key={group.name}>
              <div className="nav-label side-text">{group.name}</div>
              {group.items.map(({ path, label, icon: Icon }) => (
                <NavLink
                  key={path}
                  to={path}
                  end={path === '/'}
                  title={label}
                  aria-label={label}
                  onClick={() => setMobileOpen(false)}
                >
                  <Icon size={17} />
                  <span className="side-text">{label}</span>
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-bottom">
          {config.mock && (
            <div className="sidebar-demo" title="Demonstration mode">
              <span className="status-dot" />
              <span className="side-text">Demonstration mode</span>
            </div>
          )}
          <Link
            to="/settings"
            className="profile"
            title="Profile settings"
            onClick={() => setMobileOpen(false)}
          >
            <span className="avatar">{initials || 'A'}</span>
            <span className="side-text">
              <strong>{profileName}</strong>
              <small>
                {session?.workspaceRole === 'business' ? 'Business owner' : 'Developer'}
              </small>
            </span>
            <ChevronDown className="side-text profile-chevron" size={14} />
          </Link>
        </div>
      </aside>
      <div className="app-body">
        <header className="topbar">
          <div className="top-crumb">
            <Button
              className="mobile-trigger"
              variant="ghost"
              size="icon"
              aria-label="Open navigation"
              onClick={() => setMobileOpen(true)}
            >
              <Menu size={20} />
            </Button>
            {label && <strong>{label}</strong>}
          </div>
          <div className="top-actions">
            <button
              className="search-button"
              onClick={() => toggleSearch(true)}
              aria-label="Search workspace"
            >
              <Search size={16} />
              <span>Search anything...</span>
              <kbd>
                <Command size={11} /> K
              </kbd>
            </button>
            <NavigationGuide key={session?.user.id} userId={session?.user.id} menu={menu} />
            <Button
              size="icon"
              variant="ghost"
              aria-label={theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'}
              onClick={() => update({ theme: theme === 'light' ? 'dark' : 'light' })}
            >
              {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
            </Button>
            <Button asChild className="top-create">
              <Link to="/create" aria-label={businessLight ? 'Create post' : 'New post'}>
                <Plus size={17} />
                <span>{businessLight ? 'Create post' : 'New post'}</span>
              </Link>
            </Button>
          </div>
        </header>
        <main id="main-content" className="main-content">
          <Outlet context={{ openSignOut: () => setSignOutOpen(true) }} />
        </main>
        <footer className="site-footer">
          <nav aria-label="Information and policies">
            {footerLinks.map(({ path, label }) => (
              <Link key={path} to={path}>
                {label}
              </Link>
            ))}
          </nav>
          <small>
            © {new Date().getFullYear()} {config.name}
          </small>
        </footer>
      </div>
      <Dialog
        open={searchOpen}
        onOpenChange={toggleSearch}
        title="Search workspace"
        description="Jump to a page in your workspace."
      >
        <form
          onSubmit={(event) => {
            event.preventDefault()
            const match = entries.find((item) =>
              item.label.toLowerCase().includes(search.toLowerCase().trim()),
            )
            if (match) {
              void navigate(match.path)
              toggleSearch(false)
            }
          }}
        >
          <input
            aria-label="Find a page"
            placeholder="Search pages…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <div className="search-results">
            {entries
              .filter((item) => item.label.toLowerCase().includes(search.toLowerCase().trim()))
              .map(({ path, label, icon: Icon }) => (
                <Link key={path} to={path} onClick={() => toggleSearch(false)}>
                  <Icon size={17} />
                  {label}
                  <ArrowRight size={15} />
                </Link>
              ))}
          </div>
          <small className="muted keyboard-hint">
            <ArrowDownLeft size={14} /> Enter to open the first match
          </small>
        </form>
      </Dialog>
      <Toasts />
      {config.authEnabled && session && (
        <Button
          className="sign-out-button"
          variant="danger"
          size="icon"
          aria-label="Sign out"
          title="Sign out"
          onClick={() => setSignOutOpen(true)}
        >
          <LogOut size={23} strokeWidth={2.25} aria-hidden="true" />
        </Button>
      )}
      <Dialog
        open={signOutOpen}
        onOpenChange={(open) => {
          if (!signingOut) setSignOutOpen(open)
        }}
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          cancelSignOut.current?.focus()
        }}
        title="Sign out?"
        description="Are you sure you want to sign out?"
      >
        <div className="dialog-actions">
          <Button
            ref={cancelSignOut}
            variant="outline"
            disabled={signingOut}
            onClick={() => setSignOutOpen(false)}
          >
            Cancel
          </Button>
          <Button variant="danger" disabled={signingOut} onClick={() => void confirmSignOut()}>
            Sign out
          </Button>
        </div>
      </Dialog>
    </div>
  )
}
