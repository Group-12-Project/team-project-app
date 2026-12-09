import { useCallback, useEffect, useRef, useState } from 'react'
import App from './App.jsx'
import { productRequest, profileApi, sessionApi } from './services/profileApi.js'

function SessionScreen({ children }) {
  return (
    <div className="app-shell">
      <header className="topbar"><span className="brand">GradPath</span></header>
      <main className="main-content session-content">
        <section className="welcome-card" aria-labelledby="session-heading">{children}</section>
      </main>
    </div>
  )
}

function SignIn({ onSignIn, expired, changed }) {
  const emailInput = useRef(null)
  const passwordInput = useRef(null)
  const [state, setState] = useState('ready')
  useEffect(() => { emailInput.current.focus() }, [])

  async function submit(event) {
    event.preventDefault()
    if (state === 'submitting') return
    const fields = new FormData(event.currentTarget)
    setState('submitting')
    try {
      const session = await sessionApi.signIn(fields.get('email').trim(), fields.get('password'))
      onSignIn(session)
    } catch (error) {
      passwordInput.current.value = ''
      setState(error.code === 'INVALID_CREDENTIALS' ? 'invalid' : 'error')
    }
  }

  useEffect(() => {
    if (state === 'invalid' || state === 'error') passwordInput.current.focus()
  }, [state])

  return (
    <SessionScreen>
      <h1 id="session-heading">Sign in to GradPath</h1>
      {expired && <p role="status">Your session ended. Sign in again to continue.</p>}
      {changed && <p role="status">Your session changed in another tab. Sign in again to continue.</p>}
      {state === 'invalid' && <p role="alert">The email or password is incorrect.</p>}
      {state === 'error' && <p role="alert">We could not confirm sign-in. Please try again.</p>}
      <form className="session-form" onSubmit={submit} aria-busy={state === 'submitting'}>
        <label htmlFor="session-email">University email</label>
        <input id="session-email" name="email" type="email" autoComplete="username" ref={emailInput} required
          readOnly={state === 'submitting'} />
        <label htmlFor="session-password">Password</label>
        <input id="session-password" name="password" type="password" autoComplete="current-password"
          ref={passwordInput} required readOnly={state === 'submitting'} />
        <button className="button button--primary" disabled={state === 'submitting'}>
          {state === 'submitting' ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </SessionScreen>
  )
}

export default function AuthenticatedApp() {
  const [screen, setScreen] = useState({ name: 'checking' })
  const [retry, setRetry] = useState(0)

  const openSession = useCallback(({ editContext, role = 'student' }) => {
    const controller = new AbortController()
    const { signal } = controller
    const guarded = async (send) => {
      signal.throwIfAborted()
      try {
        const result = await send()
        signal.throwIfAborted()
        return result
      } catch (error) {
        if ((error.status === 401 || error.code === 'SESSION_CHANGED') && !signal.aborted) {
          controller.abort()
          window.location.hash = '#/profile'
          setScreen({ name: 'signed-out', expired: error.status === 401, changed: error.code === 'SESSION_CHANGED' })
        }
        throw error
      }
    }
    setScreen({
      name: 'signed-in',
      role,
      controller,
      editContext,
      repository: {
        load: () => guarded(() => profileApi.load(signal, editContext)),
        save: (profile) => guarded(() => profileApi.save(profile, signal, editContext)),
        history: () => guarded(() => profileApi.history(signal, editContext)),
        product: (path, method = 'GET', body) => guarded(() => productRequest(path, method, body, signal, editContext)),
      },
    })
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    sessionApi.check(controller.signal).then((session) => {
      if (controller.signal.aborted) return
      if (session.authenticated) openSession(session)
      else setScreen({ name: 'signed-out' })
    }).catch(() => {
      if (!controller.signal.aborted) setScreen({ name: 'check-error' })
    })
    return () => controller.abort()
  }, [openSession, retry])

  async function signOut() {
    const { controller, editContext } = screen
    controller?.abort()
    window.location.hash = '#/profile'
    setScreen({ name: 'signing-out' })
    try {
      await sessionApi.signOut(editContext)
      setScreen({ name: 'signed-out' })
    } catch (error) {
      if (error.code === 'SESSION_CHANGED') {
        setScreen({ name: 'signed-out', changed: true })
        return
      }
      setScreen({ name: 'sign-out-error', editContext })
    }
  }

  if (screen.name === 'signed-in') return <App repository={screen.repository} role={screen.role} onSignOut={signOut} />
  if (screen.name === 'signed-out') return <SignIn onSignIn={openSession} expired={screen.expired} changed={screen.changed} />

  return (
    <SessionScreen>
      <h1 id="session-heading">Your GradPath session</h1>
      {screen.name === 'checking' && <p role="status">Checking your session…</p>}
      {screen.name === 'signing-out' && <p role="status">Signing out…</p>}
      {screen.name === 'check-error' && <>
        <p role="alert">We could not check your session.</p>
        <button className="button button--primary" onClick={() => {
          setScreen({ name: 'checking' })
          setRetry((count) => count + 1)
        }}>Try again</button>
      </>}
      {screen.name === 'sign-out-error' && <>
        <p role="alert">We could not confirm sign-out. Try again to end your session.</p>
        <button className="button button--primary" onClick={signOut}>Retry sign-out</button>
      </>}
    </SessionScreen>
  )
}
