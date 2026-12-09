import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { staffHistory, canLeaveDesk } from './navigation';
import { deskClient, pendingReads } from './pendingReads';
import { Activity, ArrowUpRight, BookOpen, ChevronRight, ClipboardList, Files, Home, Image, Inbox, LayoutDashboard, LogOut, Mail, Menu, PanelTop, Search, Settings2, ShieldCheck, UserRound, Users, X } from 'lucide-react';
import type { Kind, Session } from '../shared/model';
import { Alert, ApiError, Brand, Empty, Header, LoadState, Loading, Workspace, groups, kindPaths, msg, request, roles } from './common';
import { Login, publicHome } from './Auth';
import Dashboard from './Dashboard';
import InboxDesk from './Inbox';
import ContentDesk from './Content';
import MediaDesk from './Media';
import SettingsDesk from './Settings';
import { Audit, StaffDesk } from './Staff';
import PrivacyDesk from './PrivacyDesk';
import './admin.css';
export default function AdminApp() {
  const [session, setSession] = useState<Session | null>(null),
    [checking, setChecking] = useState(true),
    [fault, setFault] = useState(''),
    [notice, setNotice] = useState(''),
    [mobile, setMobile] = useState(false),
    [busy, setBusy] = useState(false),
    [stepUp, setStepUp] = useState(false);
  const address = () => location.pathname + location.search;
  const [page, setPage] = useState(() => ({ address: address(), action: 'initial', visit: 0 }));
  const nav = useRef<ReturnType<typeof staffHistory> | null>(null);
  const access = useRef<{ session: Session | null; desk: number }>({ session: null, desk: 0 });
  const reads = useMemo(pendingReads, []);
  const accept = useCallback((s: Session | null, keepEditor = false) => {
    reads.clear();
    access.current = { session: s, desk: access.current.desk + (keepEditor ? 0 : 1) };
    setSession(s);
    setChecking(false);
  }, [reads]);
  const clear = useCallback((text: string) => {
    accept(null);
    setStepUp(false);
    setNotice(text);
    setFault('');
    setMobile(false);
  }, [accept]);
  const readSession = useCallback(() => reads.get('/session', async () => {
    const s = await request<Session>('/session');
    if (!s.staff?.uid || !s.csrf || !Object.hasOwn(roles, s.staff.role)) throw Error('Staff session is unavailable.');
    return s;
  }), [reads]);
  const verify = useCallback(async () => {
    const before = access.current;
    setChecking(true);
    setFault('');
    try {
      const s = await readSession();
      if (before === access.current) accept(s);
    } catch (e) {
      if (before !== access.current) return;
      clear('');
      if (!(e instanceof ApiError && e.status === 401)) setFault(msg(e));
    }
  }, [accept, clear, readSession]);
  const recheck = useCallback(async () => {
    const before = access.current, known = before.session;
    if (!known || document.hidden) return;
    try {
      const s = await readSession();
      if (before === access.current && (known.staff.uid !== s.staff.uid || known.staff.role !== s.staff.role || known.csrf !== s.csrf)) {
        clear('Your staff session changed. Please sign in again.');
      }
    } catch (e) {
      if (before === access.current && e instanceof ApiError && [401, 403].includes(e.status)) clear('Your session ended. Please sign in again.');
    }
  }, [clear, readSession]);
  useLayoutEffect(() => {
    const router = staffHistory(window, (address, action) => {
      setMobile(false);
      setNotice('');
      setStepUp(false);
      setPage(p => ({ address, action, visit: p.visit + 1 }));
      // Normal data reads already authorize on the server. History and client-only
      // destinations also verify identity without replacing the whole layout.
      if (action === 'pop' || /\/(profile|new)\/?(?:\?|$)/.test(address)) void recheck();
    });
    nav.current = router;
    return () => { router.dispose(); nav.current = null; };
  }, [recheck]);
  const replaceAddress = useCallback((path: string) => nav.current?.replaceAddress(path), []);
  const parts = page.address.split('?')[0].split('/').filter(Boolean).slice(1);
  const [area = '', id, detail] = parts;
  useEffect(() => {
    void verify();
    const restored = (e: PageTransitionEvent) => { if (e.persisted) void verify(); };
    // A Back/Forward Cache snapshot must not restore an old signed-in desk, even
    // for the first frame before its fresh session request completes.
    const hide = (e: PageTransitionEvent) => {
      if (e.persisted) flushSync(() => { clear(''); setChecking(true); });
    };
    window.addEventListener('pagehide', hide);
    window.addEventListener('pageshow', restored);
    return () => { window.removeEventListener('pagehide', hide); window.removeEventListener('pageshow', restored); };
  }, [verify, clear]);
  useEffect(() => {
    document.title = `${area ? area[0].toUpperCase() + area.slice(1) : 'Dashboard'} · School Office`;
  }, [area]);
  useLayoutEffect(() => {
    if (page.action === 'initial') return;
    document.getElementById('ad-main')?.focus({ preventScroll: true });
    if (page.action === 'push') window.scrollTo(0, 0);
  }, [page]);
  useEffect(() => {
    if (!session) return;
    document.addEventListener('visibilitychange', recheck);
    const timer = window.setInterval(recheck, 30000);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', recheck); };
  }, [session, recheck]);
  const menuButton = useRef<HTMLButtonElement>(null),
    closeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!mobile) return;
    closeButton.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setMobile(false);
      }
    };
    const size = () => {
      if (window.innerWidth > 790) setMobile(false);
    };
    window.addEventListener('keydown', key);
    window.addEventListener('resize', size);
    return () => {
      window.removeEventListener('keydown', key);
      window.removeEventListener('resize', size);
      if (document.activeElement?.closest('.ad-sidebar, .ad-scrim')) menuButton.current?.focus();
    };
  }, [mobile]);
  const desk = access.current.desk;
  const api = useMemo(() => deskClient(desk, () => access.current, reads, request, e => {
    if (!(e instanceof ApiError)) return;
    if (e.status === 401) clear('Please sign in again to continue.');
    else if (e.code === 'REAUTH_REQUIRED') setStepUp(true);
    else if (e.status === 403) void recheck();
  }), [desk, reads, clear, recheck]);
  const workspace = useMemo(() => session && ({ session, api, replaceAddress }), [session, api, replaceAddress]);
  const logout = async () => {
    if (busy || !canLeaveDesk()) return;
    setBusy(true);
    setNotice('');
    try {
      await api('/logout', 'POST', {});
      flushSync(() => clear(''));
      location.replace('/admin/login');
    } catch (e) {
      setNotice(msg(e));
    } finally {
      setBusy(false);
    }
  };
  if (checking || fault && !session) return <div className="ad-root"><main className="ad-gate"><Brand />{fault ? <LoadState error={fault} retry={verify} /> : <Loading />}</main></div>;
  if (!session) return <div className="ad-root"><Login reset={area === 'reset'} notice={notice} onLogin={s => {
      if (!s.staff?.uid || !s.csrf || !Object.hasOwn(roles, s.staff.role)) {
        setNotice('Sign-in returned an incomplete session.');
        return;
      }
      setNotice('');
      if (['login', 'reset'].includes(area)) { replaceAddress('/admin'); setPage(p => ({ address: '/admin', action: 'initial', visit: p.visit + 1 })); }
      accept(s);
    }} /></div>;
  const {
      staff
    } = session,
    office = ['super', 'admission'].includes(staff.role),
    edit = ['super', 'content'].includes(staff.role),
    asset = staff.role !== 'admission',
    superuser = staff.role === 'super';
  const kind = Object.keys(groups).find(k => kindPaths[k as Kind] === area) as Kind | undefined;
  const links = [{
    name: 'Overview',
    to: '',
    icon: LayoutDashboard,
    allow: true,
    group: 'WORKSPACE'
  }, {
    name: 'Admission enquiries',
    to: 'enquiries',
    icon: Inbox,
    allow: office,
    group: 'OFFICE'
  }, {
    name: 'Contact messages',
    to: 'messages',
    icon: Mail,
    allow: office,
    group: 'OFFICE'
  }, {
    name: 'Privacy requests',
    to: 'privacy-requests',
    icon: ShieldCheck,
    allow: office,
    group: 'OFFICE'
  }, {
    name: 'Content desk',
    to: 'content',
    icon: Files,
    allow: edit,
    group: 'PUBLISHING'
  }, {
    name: 'Noticeboard',
    to: 'notices',
    icon: ClipboardList,
    allow: edit,
    group: 'PUBLISHING'
  }, {
    name: 'Homepage',
    to: 'homepage',
    icon: PanelTop,
    allow: edit,
    group: 'PUBLISHING'
  }, {
    name: 'Albums',
    to: 'albums',
    icon: BookOpen,
    allow: asset,
    group: 'PUBLISHING'
  }, {
    name: 'Media library',
    to: 'media',
    icon: Image,
    allow: asset,
    group: 'PUBLISHING'
  }, {
    name: 'Site settings',
    to: 'settings',
    icon: Settings2,
    allow: edit,
    group: 'ADMINISTRATION'
  }, {
    name: 'Staff directory',
    to: 'staff',
    icon: Users,
    allow: superuser,
    group: 'ADMINISTRATION'
  }, {
    name: 'Audit log',
    to: 'audit',
    icon: Activity,
    allow: superuser,
    group: 'ADMINISTRATION'
  }].filter(l => l.allow);
  const matching = links.find(l => l.to === area),
    context = matching?.name || groups[kind!] || (area === 'profile' ? 'My profile' : 'Workspace');
  let screen: ReactNode;
  if (['', 'dashboard', 'login', 'reset'].includes(area)) screen = <Dashboard />;else if (office && ['enquiries', 'messages', 'inbox'].includes(area)) screen = <InboxDesk kind={area === 'messages' || area === 'inbox' && id === 'contact' ? 'contact' : 'admissions'} id={area === 'inbox' ? detail : id} />;else if ((edit || staff.role === 'media' && kind === 'album') && (kind || area === 'content')) screen = <ContentDesk kind={kind} id={id} />;else if (['preview', 'history'].includes(area) && asset && detail && (edit || id === 'album')) screen = <ContentDesk kind={keysForPreview(id)} id={detail} view={area} />;else if (area === 'media' && asset) screen = <MediaDesk id={id} />;else if (area === 'settings' && edit) screen = <SettingsDesk section={id} />;else if (area === 'privacy-requests' && office) screen = <PrivacyDesk session={session} />;else if (area === 'staff' && superuser) screen = <StaffDesk />;else if (area === 'audit' && superuser) screen = <Audit />;else if (area === 'profile') screen = <><Header eyebrow="ACCOUNT" title="My profile" description="Your current school workspace identity." /><div className="ad-panel ad-pad ad-stack"><div className="ad-kicker">SIGNED IN AS</div><h2>{staff.name}</h2><p>{roles[staff.role]} · {staff.uid}</p><p className="ad-hint">Access is controlled by your school administrator. Sign out before leaving a shared device.</p><button className="ad-btn" onClick={logout} disabled={busy}><LogOut size={16} /> Sign out</button></div></>;else screen = <Empty title="Workspace unavailable" detail="This page is not available to your account."><a className="ad-btn" href="/admin">Back to overview</a></Empty>;
  return <Workspace.Provider value={workspace}><div className="ad-root" onClick={e => { if (nav.current?.click(e.nativeEvent)) setMobile(false); }}>{stepUp && <Reauthenticate onClose={() => setStepUp(false)} onLogin={s => {
        if (s.staff.uid !== staff.uid || s.staff.role !== staff.role) {
          flushSync(() => clear(''));
          location.replace('/admin');
          return;
        }
        accept(s, true);
        setStepUp(false);
        setNotice('Identity verified. Review and submit your action again.');
      }} />}<a href="#ad-main" className="ad-skip">Skip to workspace</a><div className="ad-layout">{mobile && <button className="ad-scrim" aria-label="Close navigation" onClick={() => setMobile(false)} />}<aside role={mobile ? 'dialog' : undefined} aria-label="Workspace navigation" aria-modal={mobile || undefined} className={'ad-sidebar' + (mobile ? ' open' : '')}><a href="/admin" className="ad-sidebrand"><Brand /></a><button ref={closeButton} className="ad-mobile-close ad-icon" aria-label="Close menu" onClick={() => setMobile(false)}><X size={19} /></button><nav aria-label="Staff navigation">{links.map((l, i) => <div key={l.to}>{(i === 0 || links[i - 1].group !== l.group) && <div className="ad-navcap">{l.group}</div>}<a href={'/admin' + (l.to ? '/' + l.to : '')} aria-current={l.to === area || l.to === 'content' && kind && !matching ? 'page' : undefined}><l.icon size={17} />{l.name}</a></div>)}</nav><div className="ad-sidebottom"><a href="/admin/profile"><span className="ad-avatar">{staff.name.trim().slice(0, 1).toUpperCase()}</span><span><strong>{staff.name}</strong><small>{roles[staff.role]}</small></span></a><button className="ad-icon" aria-label="Sign out" onClick={logout} disabled={busy}><LogOut size={17} /></button></div></aside><div className="ad-maincol" inert={mobile}><header className="ad-topbar"><button ref={menuButton} type="button" className="ad-menu ad-icon" aria-expanded={mobile} aria-label="Open staff navigation" onClick={() => setMobile(!mobile)}><Menu size={20} /></button><span className="ad-crumb"><Home size={14} /><ChevronRight size={13} />{context}</span><div className="ad-topright"><WorkspaceSearch key={page.visit} links={links} edit={edit} /><a className="ad-site-link" href={publicHome()} rel="noreferrer">View site <ArrowUpRight size={15} /></a><a className="ad-icon" href="/admin/profile" aria-label="My profile"><UserRound size={16} /></a></div></header><main id="ad-main" className="ad-main" tabIndex={-1}><Alert text={notice} success={notice.startsWith('Identity verified')} /><Fragment key={desk + ':' + page.visit}>{screen}</Fragment></main><footer className="ad-foot"><span>School Office</span><span><ShieldCheck size={14} /> Private workspace</span></footer></div></div></div></Workspace.Provider>;
}
function keysForPreview(id?: string): Kind | undefined {
  return id && Object.hasOwn(groups, id) ? id as Kind : undefined;
}
function WorkspaceSearch({ links, edit }: { links: { name: string; to: string }[]; edit: boolean }) {
  const [search, setSearch] = useState('');
  const searchLinks = !search ? [] : [...links, ...(edit ? Object.entries(kindPaths).map(([k, to]) => ({
    name: groups[k as Kind],
    to
  })) : [])].filter((l, i, a) => a.findIndex(x => x.to === l.to) === i && l.name.toLowerCase().includes(search.toLowerCase()));
  return <div className="ad-find"><label className="ad-search"><Search size={15} /><input aria-label="Find a workspace" placeholder="Find a workspace…" type="search" value={search} onChange={e => setSearch(e.target.value)} onKeyDown={e => {
                    if (e.key === 'Escape') setSearch('');
                  }} /></label>{search && <div className="ad-findresults">{searchLinks.length ? searchLinks.map(l => <a key={l.to} href={'/admin/' + l.to}>{l.name}<ChevronRight size={13} /></a>) : <small>No matching workspace</small>}</div>}</div>;
}
function Reauthenticate({
  onClose,
  onLogin
}: {
  onClose: () => void;
  onLogin: (s: Session) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    return () => d?.close();
  }, []);
  return <dialog ref={ref} className="ad-reauth" aria-label="Verify staff identity" onCancel={onClose}><button type="button" className="ad-btn" onClick={onClose}>Cancel verification</button><Login onLogin={onLogin} reset={false} notice="For this action, verify your staff identity again. Your work stays in this tab." /></dialog>;
}
