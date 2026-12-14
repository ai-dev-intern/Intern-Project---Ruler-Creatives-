import { lazy, Suspense, useEffect, useLayoutEffect } from 'react'
import { BrowserRouter, HashRouter, Navigate, Route, Routes, useLocation } from 'react-router'
import { AuthProvider, useAuth } from './AuthContext'
import AppLayout from '@/components/layout/AppLayout'
import { Card, Empty, ResourceStatus } from '@/components/shared/ui'
import { useDeveloper } from '@/stores/developer'
import { useWorkspace } from '@/stores/workspace'
import { mockServices } from '@/services'
import { config } from './config'
import ProtectedWorkspace from '@/features/auth/ProtectedWorkspace'
import SignIn from '@/features/auth/SignIn'
import SetUpProfile from '@/features/auth/SetUpProfile'
import HelpWidget from '@/features/help/HelpWidget'

const Dashboard = lazy(() => import('@/features/dashboard/Dashboard'))
const Composer = lazy(() => import('@/features/composer/Composer'))
const Studio = lazy(() => import('@/features/ai-studio/Studio'))
const Drafts = lazy(() => import('@/features/drafts/Drafts'))
const Calendar = lazy(() => import('@/features/scheduling/Calendar'))
const History = lazy(() => import('@/features/publishing/History'))
const Integrations = lazy(() => import('@/features/platforms/Integrations'))
const PostTasks = lazy(() => import('@/features/post-tasks/PostTasks'))
const Analytics = lazy(() => import('@/features/analytics/Analytics'))
const Settings = lazy(() => import('@/features/settings/Settings'))
const InfoPage = lazy(() => import('@/features/info/InfoPage'))
const Feedback = lazy(() => import('@/features/support/Feedback'))
const Complaint = lazy(() => import('@/features/support/Complaint'))
const SupportInbox = lazy(() => import('@/features/support/Inbox'))
const Developer = import.meta.env.DEV ? lazy(() => import('@/features/developer/Developer')) : null
const Router = import.meta.env.MODE === 'github-pages' ? HashRouter : BrowserRouter

function WorkspaceTheme() {
  const { session } = useAuth()
  const theme = useWorkspace((state) => state.theme)
  const activeTheme = config.mock || (session?.workspaceRole && !session.recovery) ? theme : undefined
  useLayoutEffect(() => {
    const { dataset } = document.documentElement
    if (activeTheme) dataset.theme = activeTheme
    else delete dataset.theme
  }, [activeTheme])
  return null
}

function LegacyIdeasRedirect() {
  const { search } = useLocation()
  return <Navigate to={{ pathname: '/to-do', search }} replace />
}

function NotFound() {
  return (
    <Card>
      <Empty
        title="Page unavailable"
        description="This route is unavailable in the current workspace configuration."
        route="/"
        action="Back to dashboard"
      />
    </Card>
  )
}
export default function AppRouter() {
  const scheduling = useDeveloper((state) => state.flags.scheduling)
  useEffect(() => {
    if (!scheduling || !mockServices) return
    const { processDue } = mockServices.scheduling
    const run = () => void processDue().catch(() => undefined)
    run()
    const timer = window.setInterval(run, 15000)
    window.addEventListener('focus', run)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', run)
    }
  }, [scheduling])
  return (
    <AuthProvider>
      <WorkspaceTheme />
      <Router>
        <div className="application-frame">
          <div className="application-content">
            <Suspense
              fallback={
                <div className="main-content">
                  <ResourceStatus loading error="" refresh={() => undefined} />
                </div>
              }
            >
              <Routes>
                <Route path="/sign-in" element={<SignIn />} />
                <Route path="/auth/callback" element={<SignIn />} />
                <Route path="/setup-profile" element={<SetUpProfile />} />
                <Route element={<ProtectedWorkspace />}>
                  <Route element={<AppLayout />}>
                    <Route index element={<Dashboard />} />
                    <Route path="create" element={<Composer />} />
                    <Route path="studio" element={<Studio />} />
                    <Route path="drafts" element={<Drafts />} />
                    {scheduling && <Route path="calendar" element={<Calendar />} />}
                    <Route path="history" element={<History />} />
                    <Route path="integrations" element={<Integrations />} />
                    <Route path="to-do" element={<PostTasks />} />
                    <Route path="ideas" element={<LegacyIdeasRedirect />} />
                    <Route path="analytics" element={<Analytics />} />
                    <Route path="settings" element={<Settings />} />
                    <Route path="about-us" element={<InfoPage />} />
                    <Route path="contact-us" element={<InfoPage />} />
                    <Route path="help" element={<InfoPage />} />
                    <Route path="terms-and-conditions" element={<InfoPage />} />
                    <Route path="privacy-policy" element={<InfoPage />} />
                    <Route path="feedback" element={<Feedback />} />
                    <Route path="complaint" element={<Complaint />} />
                    <Route path="feedback-inbox" element={<SupportInbox />} />
                    {Developer && config.devtools && (
                      <Route path="developer" element={<Developer />} />
                    )}
                    <Route path="*" element={<NotFound />} />
                  </Route>
                </Route>
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </div>
          <HelpWidget />
        </div>
      </Router>
    </AuthProvider>
  )
}
