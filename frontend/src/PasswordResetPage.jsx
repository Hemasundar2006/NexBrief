import { useState } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { api } from './api';
import './auth.css';

export default function PasswordResetPage({ request = false }) {
  const [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [error, setError] = useState('');
  async function submit(event) {
    event.preventDefault(); setBusy(true); setError(''); setMessage('');
    const values = Object.fromEntries(new FormData(event.currentTarget));
    try {
      if (request) { await api('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email: values.email }) }); setMessage('If an account exists, we sent a reset link. Check your inbox.'); }
      else { if (values.password !== values.confirmPassword) throw new Error('Passwords do not match.'); await api('/auth/reset-password', { method: 'POST', body: JSON.stringify({ token: new URLSearchParams(window.location.search).get('token'), newPassword: values.password }) }); setMessage('Password updated. You can now sign in.'); }
    } catch (problem) { setError(problem.message || 'We could not complete that request.'); } finally { setBusy(false); }
  }
  return <main className="auth-page"><header className="auth-topbar"><a className="auth-brand" href="/"><b>nexbrief<span>.</span></b></a><a className="auth-back" href="/sign-in">Back to sign in</a></header><section className="auth-layout"><div className="auth-story"><span className="auth-kicker">NEXBRIEF / ACCOUNT SECURITY</span><h1>{request ? <>Reset your<br/><span>password.</span></> : <>Choose a<br/><span>new password.</span></>}</h1><p>{request ? 'We will email you a secure link to regain access to your workspace.' : 'Use a strong password with at least 12 characters, a number, and a symbol.'}</p><div className="auth-proof"><Check size={16}/><span>Your reset link expires after 30 minutes</span></div></div><form className="auth-card" onSubmit={submit}><div className="auth-card-heading"><span>ACCOUNT SECURITY</span><h2>{request ? 'Forgot password?' : 'Reset password'}</h2><p>{request ? 'Enter the email used for your NexBrief account.' : 'Set your new password below.'}</p></div>{request ? <label>Email address<input name="email" type="email" autoComplete="email" required placeholder="you@example.com"/></label> : <><label>New password<input name="password" type="password" autoComplete="new-password" minLength="12" required/></label><label>Confirm password<input name="confirmPassword" type="password" autoComplete="new-password" minLength="12" required/></label></>}{error && <p className="auth-error" role="alert">{error}</p>}{message && <p className="auth-success" role="status">{message}</p>}<button className="auth-submit" disabled={busy || Boolean(message)}><span>{busy ? 'Please wait…' : request ? 'Email reset link' : 'Update password'}</span><ArrowRight size={17}/></button>{!request && <p className="auth-switch"><a href="/sign-in">Return to sign in</a></p>}</form></section></main>;
}
