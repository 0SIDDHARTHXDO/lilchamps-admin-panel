import { useEffect, useState, type FormEvent } from 'react';
import { ChevronRight, Plus, RefreshCw, ShieldCheck, UserRound } from 'lucide-react';
import type { Staff, Role } from '../shared/model';
import { Alert, Badge, Empty, Field, Header, LoadState, Pager, SearchBox, msg, pretty, roles, useDesk, useLoad, when } from './common';
import { cloudAuth, serverPasswordAuth } from './Auth';
type Member = Staff & {
  active: boolean;
  email: string;
  lastAccessAt?: string;
};
type Log = {
  id: string;
  actor: string;
  action: string;
  target?: string;
  targetId?: string;
  outcome?: string;
  at: string;
  rowCount?: number;
};
export function StaffDesk() {
  const {
      api,
      session
    } = useDesk(),
    r = useLoad<{
      items: Member[];
    }>('/staff');
  const [q, setQ] = useState(''),
    [selected, setSelected] = useState<Member | 'new' | null>(null),
    [key, setKey] = useState(0),
    [ok, setOk] = useState('');
  return <><Header eyebrow="ADMINISTRATION / PEOPLE" title="Staff directory" description="Manage provisioned staff accounts and their access to the workspace."><button className="ad-btn primary" onClick={() => {
        setSelected('new');
        setKey(k => k + 1);
        setOk('');
      }}><Plus size={16} /> Add staff</button></Header><Alert success text={ok} />{selected && <MemberForm key={key} member={selected === 'new' ? undefined : selected} close={() => setSelected(null)} finish={async text => {
      setSelected(null);
      setOk(text);
      await r.load();
    }} />}<section className="ad-panel"><div className="ad-filters"><SearchBox placeholder="Search staff name, role or email" value={q} onChange={setQ} /><button className="ad-icon" aria-label="Refresh staff" onClick={r.load}><RefreshCw size={15} /></button></div>{!r.data ? <LoadState error={r.error} retry={r.load} /> : r.data.items.filter(u => [u.name, u.email, roles[u.role]].join(' ').toLowerCase().includes(q.toLowerCase())).map(u => <button className="ad-row" key={u.uid} onClick={() => {
        setSelected(u);
        setKey(k => k + 1);
        setOk('');
      }}><span className="ad-tile"><UserRound size={18} /></span><div className="grow"><strong>{u.name}{session.staff.uid === u.uid ? ' (you)' : ''}</strong><small>{roles[u.role]} · {u.email}</small></div><Badge value={u.active ? 'active' : 'disabled'} /><ChevronRight size={15} /></button>)}{r.data && !r.data.items.some(u => [u.name, u.email, roles[u.role]].join(' ').toLowerCase().includes(q.toLowerCase())) && <Empty title="No matching staff" />}</section></>;
}
function MemberForm({
  member,
  close,
  finish
}: {
  member?: Member;
  close: () => void;
  finish: (s: string) => void;
}) {
  const {
    api,
    session
  } = useDesk();
  const [name, setName] = useState(member?.name || ''),
    [email, setEmail] = useState(member?.email || ''),
    [role, setRole] = useState<Role>(member?.role || 'admission'),
    [active, setActive] = useState(member?.active ?? true),
    [password, setPassword] = useState(''),
    [err, setErr] = useState(''),
    [busy, setBusy] = useState(false);
  const self = member?.uid === session.staff.uid;
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || self || !confirm(member ? 'Apply these access changes and revoke this staff member’s existing sessions?' : 'Provision this staff account with the selected role?')) return;
    setBusy(true);
    setErr('');
    try {
      await api(member ? '/staff/' + encodeURIComponent(member.uid) : '/staff', member ? 'PATCH' : 'POST', member ? {
        name,
        role,
        active
      } : {
        email: email.trim(),
        name,
        role,
        ...(cloudAuth ? {} : {
          password
        })
      });
      setPassword('');
      finish(member ? 'Staff access updated. Existing sessions were revoked.' : 'Staff account provisioned.');
    } catch (e) {
      setErr(msg(e));
    } finally {
      setBusy(false);
    }
  }
  async function revoke() {
    if (!member || self || busy || !confirm('End all active sessions for this staff member?')) return;
    setBusy(true);
    setErr('');
    try {
      await api('/staff/' + encodeURIComponent(member.uid) + '/revoke', 'POST', {});
      finish('All sessions for this staff member were revoked.');
    } catch (e) {
      setErr(msg(e));
    } finally {
      setBusy(false);
    }
  }
  return <form className="ad-panel ad-pad ad-stack" onSubmit={submit}><h2>{member ? 'Staff account' : 'Provision staff'}</h2><p>{self ? 'Your account is read-only here to prevent accidental lockout.' : member ? 'Role and access edits end all active sessions.' : cloudAuth ? 'First provision and verify this email in the school identity provider. No password is sent by this workspace.' : serverPasswordAuth ? 'Create a server-managed staff account. Share its credentials only through a private channel.' : 'Create a local preview account. Share its credentials privately through an approved channel.'}</p><Alert text={err} /><fieldset disabled={busy || self}><div className="ad-formgrid"><Field label="Staff name"><input required value={name} maxLength={100} onChange={e => setName(e.target.value)} /></Field><Field label="Staff email"><input type="email" required disabled={!!member} value={email} onChange={e => setEmail(e.target.value)} /></Field><Field label="Workspace role"><select value={role} onChange={e => setRole(e.target.value as Role)}>{Object.entries(roles).map(([r, n]) => <option key={r} value={r}>{n}</option>)}</select></Field>{member ? <Field label="Access"><select value={active ? 'active' : 'disabled'} onChange={e => setActive(e.target.value === 'active')}><option value="active">Active</option><option value="disabled">Disabled</option></select></Field> : !cloudAuth && <Field label={serverPasswordAuth ? 'Staff password' : 'Local password'} hint="Use a unique password of at least 12 characters."><input required type="password" minLength={12} maxLength={512} autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} /></Field>}</div></fieldset>{member && <small>Last access: {when(member.lastAccessAt)}</small>}<div className="ad-actions">{!self && <button className="ad-btn primary" disabled={busy}>{busy ? 'Working…' : member ? 'Save access changes' : 'Provision account'}</button>}{member && !self && <button className="ad-btn" type="button" disabled={busy} onClick={revoke}>Revoke sessions</button>}<button type="button" className="ad-btn" disabled={busy} onClick={close}>Close</button></div></form>;
}
export function Audit() {
  const r = useLoad<{
      items: Log[];
    }>('/audit'),
    [q, setQ] = useState(''),
    [from, setFrom] = useState(''),
    [to, setTo] = useState(''),
    [page, setPage] = useState(0);
  useEffect(() => setPage(0), [q, from, to]);
  const logs = (r.data?.items || []).filter(x => (!from || x.at.slice(0, 10) >= from) && (!to || x.at.slice(0, 10) <= to) && [x.action, x.actor, x.target || x.targetId].join(' ').toLowerCase().includes(q.toLowerCase()));
  return <><Header eyebrow="ADMINISTRATION / GOVERNANCE" title="Audit log" description="Review the most recent server-recorded changes to the workspace."><button className="ad-btn" disabled={r.loading} onClick={r.load}><RefreshCw size={15} /> Refresh</button></Header><section className="ad-panel"><div className="ad-filters"><SearchBox value={q} onChange={setQ} placeholder="Search actor, action or target" /><Field label="From (UTC)"><input type="date" value={from} max={to || undefined} onChange={e => setFrom(e.target.value)} /></Field><Field label="To (UTC)"><input type="date" value={to} min={from || undefined} onChange={e => setTo(e.target.value)} /></Field></div><div className="ad-panelhead"><h2>Activity trail</h2><ShieldCheck size={17} /></div>{!r.data ? <LoadState error={r.error} retry={r.load} /> : logs.length ? logs.slice(page * 25, page * 25 + 25).map(x => <div className="ad-row" key={x.id}><div className="grow"><strong>{pretty(x.action.replace(/\./g, ' '))}</strong><small>Actor: {x.actor} · Target: {x.target || x.targetId || '—'}{typeof x.rowCount === 'number' ? ` · ${x.rowCount} rows` : ''}</small></div><small>{when(x.at)}</small></div>) : <Empty title="No matching activity" />}{r.data && <Pager page={page} total={logs.length} onPage={setPage} />}</section></>;
}
