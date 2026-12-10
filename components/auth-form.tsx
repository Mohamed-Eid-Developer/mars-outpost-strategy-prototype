'use client'

import { useState, type FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { authClient } from '@/lib/auth-client'

export function AuthForm({ mode }: { mode: 'sign-in' | 'sign-up' }) {
  const router = useRouter()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const isSignUp = mode === 'sign-up'

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setLoading(true)
    try {
      const result = isSignUp
        ? await authClient.signUp.email({ name, email, password })
        : await authClient.signIn.email({ email, password })
      if (result.error) {
        setError(isSignUp ? 'Unable to create an account with those details.' : 'Email or password is incorrect.')
        return
      }
      router.push('/')
      router.refresh()
    } catch {
      setError('Authentication is temporarily unavailable. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="auth-screen">
      <div className="auth-panel">
        <Link className="auth-brand" href="/" aria-label="Mission Outpost home">
          <span className="auth-brand-mark">A</span>
          <span>ARES <small>MISSION CONTROL</small></span>
        </Link>
        <div className="eyebrow orange-text">SECURE COMMAND ACCESS</div>
        <h1>{isSignUp ? <>Create commander <em>account</em></> : <>Welcome <em>back</em></>}</h1>
        <p className="auth-intro">Sign in to keep your outpost and mission records synced to your account.</p>
        <form className="auth-form" onSubmit={handleSubmit}>
          {isSignUp && <label>Commander name<input autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} required maxLength={80} /></label>}
          <label>Email address<input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required maxLength={254} /></label>
          <label>Password<input type="password" autoComplete={isSignUp ? 'new-password' : 'current-password'} value={password} onChange={(event) => setPassword(event.target.value)} required minLength={8} maxLength={128} /></label>
          {error && <p className="auth-error" role="alert">{error}</p>}
          <button className="btn-primary auth-submit" type="submit" disabled={loading}>{loading ? 'AUTHENTICATING…' : isSignUp ? 'CREATE ACCOUNT' : 'SIGN IN'}<span aria-hidden="true">→</span></button>
        </form>
        <p className="auth-switch">{isSignUp ? 'Already registered?' : 'New to the outpost?'}{' '}
          <Link href={isSignUp ? '/sign-in' : '/sign-up'}>{isSignUp ? 'Sign in' : 'Create an account'}</Link>
        </p>
        <div className="auth-foot"><span className="signal-dot"/> ENCRYPTED SESSION · PRIVATE CLOUD SAVE</div>
      </div>
    </main>
  )
}
