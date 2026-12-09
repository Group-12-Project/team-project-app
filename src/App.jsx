import { useEffect, useRef, useState } from 'react'
import ProfilePage from './pages/ProfilePage.jsx'
import { Courses, CourseDetail, Moderation } from './pages/product/Courses.jsx'
import { Goals, Preferences, Schedule } from './pages/product/Planning.jsx'
import { Account, Advising, AdvisingDetail, Skills } from './pages/product/PeopleAndSkills.jsx'
import { loadProfile } from './services/profileService.js'

const navigationItems = [
  { label: 'Home', href: '#/' },
  { label: 'Classes', href: '#/classes' },
  { label: 'Schedule', href: '#/schedule', role: 'student' },
  { label: 'Career Readiness', href: '#/career' },
  { label: 'Course ratings', href: '#/ratings' },
  { label: 'Goals and recommendations', href: '#/goals', role: 'student', product: true },
  { label: 'Advising', href: '#/advising', role: 'advisor', product: true },
  { label: 'Moderation', href: '#/moderation', role: 'admin', product: true },
  { label: 'My Profile', href: '#/profile' },
  { label: 'Preferences', href: '#/preferences', role: 'student' },
]

function getRoute() {
  return window.location.hash.replace(/^#\/?/, '') || 'home'
}

function productPage(route, api, role) {
  const [page, id, extra] = route.split('/')
  if (!api || extra !== undefined) return null
  if (page === 'classes' || page === 'ratings') return id
    ? <CourseDetail key={route} api={api} id={id} ratings={page === 'ratings'} />
    : <Courses key={route} api={api} ratings={page === 'ratings'} />
  if (page === 'career' && !id) return <Skills api={api} />
  if (role === 'student' && page === 'schedule' && !id) return <Schedule api={api} />
  if (role === 'student' && page === 'goals' && !id) return <Goals api={api} />
  if (role === 'student' && page === 'preferences' && !id) return <Preferences api={api} />
  if (role === 'advisor' && page === 'advising') return id
    ? <AdvisingDetail key={id} api={api} id={id} /> : <Advising api={api} />
  if (role === 'admin' && page === 'moderation' && !id) return <Moderation api={api} />
  if (role !== 'student' && page === 'profile' && !id) return <Account api={api} role={role} />
  return null
}

function App({ repository, onSignOut, role = 'student' }) {
  const student = role === 'student'
  const api = repository?.product

  const [route, setRoute] = useState(getRoute)
  const content = productPage(route, api, role)
  const [profile, setProfile] = useState(() => repository ? null : loadProfile())
  const [loadState, setLoadState] = useState(repository && student ? 'loading' : 'ready')
  const [retry, setRetry] = useState(0)
  const mainContent = useRef(null)

  useEffect(() => {
    if (!repository || !student) return
    let active = true
    repository.load().then((savedProfile) => {
      if (active) {
        setProfile(savedProfile)
        setLoadState('ready')
      }
    }).catch((error) => {
      if (active) setLoadState(error.code === 'PROFILE_NOT_FOUND' ? 'missing' : 'error')
    })
    return () => { active = false }
  }, [repository, retry, student])

  useEffect(() => {
    const handleHashChange = () => setRoute(getRoute())
    window.addEventListener('hashchange', handleHashChange)
    return () => window.removeEventListener('hashchange', handleHashChange)
  }, [])

  useEffect(() => {
    if (onSignOut && loadState === 'ready') mainContent.current?.focus()
  }, [onSignOut, loadState])

  const header = (
    <header className="topbar">
      <a className="brand" href="#/" aria-label="GradPath home">GradPath</a>
      <div className="topbar-actions">
        {profile && <div className="current-user">
          <span className="current-user__avatar" aria-hidden="true">
            {profile.preferredName.split(' ').map((name) => name[0]).join('').slice(0, 2)}
          </span>
          <span>{profile.preferredName}</span>
        </div>}
        {onSignOut && <button className="button button--sign-out" onClick={onSignOut}>Sign out</button>}
      </div>
    </header>
  )

  if (loadState !== 'ready') {
    return <div className="app-shell">
      {onSignOut && header}
      <main className="main-content">
        {loadState === 'loading' ? <p role="status">Loading your profile…</p> : <>
          <p role="alert">{loadState === 'missing' ? 'Your profile was not found. Contact the development team.' : 'We could not load your profile. Please try again.'}</p>
          <button className="button button--primary" onClick={() => {
            setLoadState('loading')
            setRetry((value) => value + 1)
          }}>Try again</button>
        </>}
      </main>
    </div>
  }

  return (
    <div className="app-shell">
      {header}

      <div className="app-layout">
        <aside className="sidebar">
          <nav aria-label="Primary navigation">
            <ul className="nav-list">
              {navigationItems.filter((item) => (!item.role || item.role === role) && (!item.product || api)).map((item) => {
                const itemRoute = item.href.replace(/^#\/?/, '') || 'home'
                const isActive =
                  route === itemRoute || route.startsWith(`${itemRoute}/`)
                return (
                  <li key={item.href}>
                    <a
                      className={isActive ? 'nav-link nav-link--active' : 'nav-link'}
                      href={item.href}
                      aria-current={isActive ? 'page' : undefined}
                    >
                      {item.label}
                    </a>
                  </li>
                )
              })}
            </ul>
          </nav>
        </aside>

        <main id="main-content" className="main-content" ref={mainContent} tabIndex={-1}>
          {route === 'home' ? (
            <section className="welcome-card" aria-labelledby="welcome-heading">
                            <h1 id="welcome-heading">Welcome to GradPath</h1>
              <p>{role === 'advisor' ? 'Review your assigned students and their academic plans.' :
                role === 'admin' ? 'Review pending course feedback before it is published.' :
                'Explore classes, track your degree progress, and plan your next term.'}</p>
              <div className="product-actions">
                <a className="button button--primary" href={role === 'advisor' ? '#/advising' : role === 'admin' ? '#/moderation' : '#/profile'}>
                  {role === 'advisor' ? 'Open advising' : role === 'admin' ? 'Review course feedback' : 'View my profile'}
                </a>
                {student && api && <a className="button button--secondary" href="#/classes">Browse classes</a>}
              </div>
            </section>
          ) : student && (route === 'profile' || route === 'profile/edit') ? (
            <ProfilePage
              mode={route === 'profile/edit' ? 'edit' : 'view'}
              profile={profile}
              onProfileChange={setProfile}
              repository={repository}
            />
          ) : content ?? (
            <section aria-labelledby="not-found-heading">
              <h1 id="not-found-heading">{api ? 'Page unavailable' : 'Coming in a future sprint'}</h1>
              <p>Choose a page from the navigation.</p>
              <a className="button button--secondary" href="#/">Go to Home</a>
            </section>
          )}
        </main>
      </div>
    </div>
  )
}

export default App

