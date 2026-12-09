import { useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, Eye, EyeOff, LockKeyhole, ShieldCheck } from 'lucide-react';
import type { Session } from '../shared/model';
import { Alert, ApiError, Brand, Field, msg, request } from './common';

export const publicHome = () => document.getElementById('root')?.dataset.publicHome || '/';
export const serverPasswordAuth = true;
export const cloudAuth = false;

export function Login({ onLogin, reset, notice }: { onLogin: (s: Session) => void; reset: boolean; notice: string }) {
  const [email, setEmail] = useState(''), [password, setPass] = useState('');
  const [show, setShow] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('');
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || reset) return;
    setBusy(true); setError('');
    try {
      const session = await request<Session>('/session', 'POST', { email: email.trim(), password });
      setPass(''); onLogin(session);
    } catch (e) {
      setError(e instanceof ApiError && e.status === 401 ? 'Unable to sign in. Check your staff credentials and try again.' : msg(e));
    } finally { setBusy(false); }
  }
  return <main className="ad-login"><section className="ad-login-art" aria-label="Staff workspace"><Brand /><div className="ad-login-caption"><div className="ad-kicker"><span className="ad-rule" />STAFF EDITION</div><h2>The school<br /><em>workspace.</em></h2><p>One place to care for the school website and the enquiries behind it.</p></div><span className="ad-login-foot">School Office <span>/</span> Administration</span></section><section className="ad-login-right"><a className="ad-back" href={publicHome()} rel="noreferrer"><ArrowLeft size={16} /> School website</a><div className="ad-login-form"><div className="ad-lock"><LockKeyhole size={24} /></div><div className="ad-kicker">AUTHORIZED STAFF</div><h1>{reset ? 'Reset password' : 'Staff sign in'}</h1><p>{reset ? 'Password recovery is managed privately in the Vercel project settings.' : 'Sign in with your school staff account to continue.'}</p><Alert text={notice} /><Alert text={error} />{reset ? <><div className="ad-note">Change the server-only administrator password hash in Vercel and redeploy the staff project. No reset email will be sent.</div><a className="ad-back" href="/admin/login"><ArrowLeft size={15} /> Back to sign in</a></> : <><form onSubmit={submit} className="ad-stack"><Field label="Staff email"><input required type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} placeholder="Your school email address" /></Field><Field label="Password"><span className="ad-pw"><input required type={show ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={e => setPass(e.target.value)} placeholder="Enter your password" /><button type="button" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)}>{show ? <EyeOff size={18} /> : <Eye size={18} />}</button></span></Field><a className="ad-textlink" href="/admin/reset">Forgot your password?</a><button className="ad-btn primary large" disabled={busy}>{busy ? 'Please wait…' : 'Sign in'}<ArrowRight size={17} /></button></form><div className="ad-note"><strong>Secure school office</strong><br />Your credentials are verified by the school server. Firebase Authentication is not used.</div></>}</div><div className="ad-security"><ShieldCheck size={15} /> Private staff access</div></section></main>;
}
