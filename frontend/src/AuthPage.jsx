import { useEffect, useState } from 'react';
import { ArrowRight, Check, CircleHelp, AlertTriangle, Eye, EyeOff, WandSparkles } from 'lucide-react';
import { authToken, clientFlowApi, api } from './api';
import './auth.css';

export default function AuthPage({ mode = 'signup' }) {
  const signup = mode === 'signup';
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [platformStatus, setPlatformStatus] = useState(null);

  function suggestPassword() {
    const groups = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnopqrstuvwxyz', '23456789', '!@#$%&*'];
    const all = groups.join('');
    const random = (limit) => {
      const range = Math.floor(0x100000000 / limit) * limit;
      let value;
      do { value = crypto.getRandomValues(new Uint32Array(1))[0]; } while (value >= range);
      return value % limit;
    };
    const chars = [...groups.map(group => group[random(group.length)]), ...Array.from({ length: 16 }, () => all[random(all.length)])];
    for (let i = chars.length - 1; i > 0; i--) { const j = random(i + 1); [chars[i], chars[j]] = [chars[j], chars[i]]; }
    setPassword(chars.join(''));
    setShowPassword(true);
  }

  useEffect(() => {
    api('/status')
      .then(res => setPlatformStatus(res))
      .catch(() => {});
  }, []);

  async function submit(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    const form = new FormData(event.currentTarget);
    try {
      const result = signup
        ? await clientFlowApi.register({
            name: form.get('name'),
            email: form.get('email'),
            password: form.get('password'),
            profession: form.get('profession'),
            serviceRole: form.get('profession') === 'creative' ? 'custom-service' : form.get('profession'),
            serviceConsent: form.get('serviceConsent') === 'on',
            aiConsent: form.get('aiConsent') === 'on',
            marketingConsent: false,
          })
        : await clientFlowApi.login(form.get('email'), form.get('password'));
      authToken.set(result.data.accessToken);
      const next = new URLSearchParams(window.location.search).get('next');
      const destination = next === '/feedback' ? '/feedback' : '/';
      window.location.assign(window.location.hostname.startsWith('app.') || window.location.hostname === 'localhost' ? destination : `https://app.nexbrief.in${destination}`);
    } catch (err) {
      setError(err.message || 'We couldn’t complete that request. Please try again.');
      setBusy(false);
    }
  }

  return <main className="auth-page">
    <header className="auth-topbar"><a className="auth-brand" href="/"><b>nexbrief<span>.</span></b></a><a className="auth-back" href="/">Back to home</a></header>
    <section className="auth-layout">
      <div className="auth-story"><span className="auth-kicker">NEXBRIEF / MANAGE YOUR CLIENT WORK</span><h1>{signup ? <>Every client.<br/><span>One clear next step.</span></> : <>Welcome back<br/><span>to NexBrief.</span></>}</h1><p>{signup ? 'Keep client details, follow-ups, proposals, and payments in one place.' : 'Sign in to continue managing your client work.'}</p><div className="auth-proof"><Check size={16}/><span>Built for freelance web developers and video editors</span></div></div>
      <form className="auth-card" onSubmit={submit}>
        <div className="auth-card-heading"><span>{signup ? 'CREATE AN ACCOUNT' : 'WELCOME BACK'}</span><h2>{signup ? 'Create your account' : 'Sign in'}</h2><p>{signup ? 'Set up your workspace and start adding clients.' : 'Enter your email and password.'}</p></div>
        {signup && (platformStatus?.pauseRegistrations || platformStatus?.maintenance) && (
          <div className="auth-maintenance-alert" role="alert">
            <AlertTriangle size={16}/>
            <span>{platformStatus.notice || 'New account registrations are temporarily paused for maintenance.'}</span>
          </div>
        )}
        {!signup && platformStatus?.maintenance && (
          <div className="auth-maintenance-alert" role="alert">
            <AlertTriangle size={16}/>
            <span>{platformStatus.notice || 'NexBrief is currently undergoing maintenance. Administrator sign in is still active.'}</span>
          </div>
        )}
        {signup && <label>Your name<input name="name" autoComplete="name" placeholder="Alex Morgan" minLength="2" maxLength="100" required/></label>}
        <label>Email address<input name="email" type="email" autoComplete="email" placeholder="you@example.com" required/></label>
        <label>Password<span className="auth-password-field"><input name="password" type={showPassword ? 'text' : 'password'} autoComplete={signup ? 'new-password' : 'current-password'} minLength={signup ? 12 : 1} maxLength="128" placeholder={signup ? 'Create a password' : 'Enter your password'} value={password} onChange={event=>setPassword(event.target.value)} required/><button type="button" aria-label={showPassword?'Hide password':'Show password'} onClick={()=>setShowPassword(value=>!value)}>{showPassword?<EyeOff size={16}/>:<Eye size={16}/>}</button></span></label>
        {signup&&<button type="button" className="auth-suggest-password" onClick={suggestPassword}><WandSparkles size={15}/> Suggest a strong password</button>}
        {signup && <label>What best describes your work?<select name="profession" defaultValue="web-developer"><option value="web-developer">Freelance web developer</option><option value="video-editor">Freelance video editor</option><option value="creative">Another creative service</option></select></label>}
        {signup && <div className="auth-consents"><label><input type="checkbox" name="serviceConsent" required/><span>I agree to the <a href="#terms">Terms</a> and <a href="#privacy">Privacy Policy</a>.</span></label><label><input type="checkbox" name="aiConsent"/><span>Let AI help write client messages. You can review every message before sending. (Optional)</span></label></div>}
<div className="auth-trust-badges">
  <span>🔓 Your data, always yours — one-click export</span>
  <span>🔐 Secure payments</span>
</div>
        {error && <p className="auth-error" role="alert">{error}</p>}
        <button className="auth-submit" type="submit" disabled={busy}><span>{busy ? 'Please wait…' : signup ? 'Start free' : 'Sign in'}</span><ArrowRight size={17}/></button>
        <p className="auth-switch">{signup ? 'Already have an account?' : 'New to NexBrief?'} <a href={signup ? '/sign-in' : '/start-free'}>{signup ? 'Sign in' : 'Start free'}</a></p>
        {!signup && <p className="auth-switch"><a href="/forgot-password">Forgot your password?</a></p>}
      </form>
    </section>
    <footer className="auth-footer"><span><CircleHelp size={14}/> Manage each client from first contact to payment.</span><span>© 2026 NexBrief</span></footer>
  </main>;
}
