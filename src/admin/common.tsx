import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { registerDirty } from './navigation';
import { AlertCircle, ArrowLeft, BookOpen, CheckCircle2, ChevronLeft, ChevronRight, CircleDashed, LoaderCircle, Search } from 'lucide-react';
import type { Session, Role, Kind } from '../shared/model';
export type Method = 'GET' | 'POST' | 'PATCH';
export class ApiError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message);
  }
}
export async function request<T>(path: string, method: Method = 'GET', data?: unknown, csrf?: string, blob = false): Promise<T> {
  const form = data instanceof FormData;
  const ctl = new AbortController();
  const timer = window.setTimeout(() => ctl.abort(), form ? 120000 : 25000);
  try {
    const res = await fetch('/api/v1/admin' + path, {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
      signal: ctl.signal,
      headers: {
        ...(data !== undefined && !form ? {
          'Content-Type': 'application/json'
        } : {}),
        ...(method !== 'GET' && csrf ? {
          'x-csrf-token': csrf
        } : {})
      },
      body: data === undefined ? undefined : form ? data : JSON.stringify(data)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new ApiError(res.status, ((typeof err.message === 'string' ? err.message : typeof err.error === 'string' ? err.error : undefined) || ({
        401: 'Your session has expired. Please sign in again.',
        403: 'Your account cannot perform this action.',
        409: 'Another change was saved first. Review the latest revision before trying again.',
        429: 'Too many requests. Please wait and try again.'
      } as Record<number, string>)[res.status] || 'The service could not complete this request. Please try again.') + (err.fieldErrors && typeof err.fieldErrors === 'object' ? ' Fields: ' + Object.keys(err.fieldErrors).slice(0, 12).map(pretty).join(', ') + '.' : ''), err.code);
    }
    if (blob) {
      if (!/csv|octet-stream/i.test(res.headers.get('content-type') || '')) throw new Error('The service did not return a CSV export.');
      return (await res.blob()) as T;
    }
    if (res.status === 204) return undefined as T;
    return (await res.json()) as T;
  } catch (e) {
    if (e instanceof ApiError) throw e;
    if (e instanceof TypeError || e instanceof DOMException && e.name === 'AbortError') throw new Error('The service could not be reached. Check your connection and try again.');
    throw e;
  } finally {
    window.clearTimeout(timer);
  }
}
export type Client = <T>(path: string, method?: Method, data?: unknown, blob?: boolean) => Promise<T>;
export const Workspace = createContext<{
  session: Session;
  api: Client;
  replaceAddress: (path: string) => void;
} | null>(null);
export function useDesk() {
  const x = useContext(Workspace);
  if (!x) throw Error('Workspace unavailable');
  return x;
}
export function useLoad<T>(path: string) {
  const {
    api
  } = useDesk();
  const [data, setData] = useState<T | null>(null),
    [error, setError] = useState(''),
    [loading, setLoading] = useState(true);
  const seq = useRef(0);
  const load = useCallback(async () => {
    const n = ++seq.current;
    setLoading(true);
    setError('');
    try {
      const result = await api<T>(path);
      if (n === seq.current) setData(result);
    } catch (e) {
      if (n === seq.current) {
        setData(null);
        setError(msg(e));
      }
    } finally {
      if (n === seq.current) setLoading(false);
    }
  }, [api, path]);
  useEffect(() => {
    setData(null);
    void load();
    return () => {
      seq.current++;
    };
  }, [load]);
  return {
    data,
    setData,
    error,
    loading,
    load
  };
}
export const roles: Record<Role, string> = {
  super: 'Super administrator',
  admission: 'Admissions manager',
  media: 'Media manager',
  content: 'Content manager'
};
export const groups: Record<Kind, string> = {
  notice: 'Notices',
  page: 'Pages',
  section: 'Homepage sections',
  event: 'Events',
  album: 'Albums',
  video: 'Videos',
  faculty: 'Faculty',
  achievement: 'Achievements',
  testimonial: 'Testimonials'
};
export const kindPaths: Record<Kind, string> = {
  notice: 'notices',
  page: 'pages',
  section: 'homepage',
  event: 'events',
  album: 'albums',
  video: 'videos',
  faculty: 'faculty',
  achievement: 'achievements',
  testimonial: 'testimonials'
};
export const msg = (e: unknown) => e instanceof Error ? e.message : 'Something went wrong. Please try again.';
export function pretty(s: string | undefined) {
  return (s || '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[-_]/g, ' ').replace(/^./, c => c.toUpperCase());
}
const dates = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
export const officeTimeZone = dates.resolvedOptions().timeZone;
export function when(value?: string) {
  if (!value) return '—';
  const d = new Date(value);
  return isNaN(+d) ? '—' : dates.format(d);
}
export function safeImage(s?: string) {
  return !!s && /^\/(?!\/)[a-zA-Z0-9_./%?=&-]+$/.test(s);
}
export function useDirty(dirty: boolean) {
  useLayoutEffect(() => {
    if (!dirty) return;
    const release = registerDirty();
    const f = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', f);
    return () => { release(); window.removeEventListener('beforeunload', f); };
  }, [dirty]);
}
export function Brand() {
  const school = document.getElementById('root')?.dataset.schoolLabel;
  return <div className="ad-brand"><span className="ad-mark"><BookOpen size={23} strokeWidth={1.6} /></span><span>{school || 'School Office'}<small>STAFF WORKSPACE</small></span></div>;
}
export function Header({
  eyebrow,
  title,
  description,
  children
}: {
  eyebrow: string;
  title: string;
  description?: string;
  children?: ReactNode;
}) {
  return <header className="ad-heading"><div><div className="ad-kicker">{eyebrow}</div><h1>{title}</h1>{description && <p>{description}</p>}</div>{children && <div className="ad-actions">{children}</div>}</header>;
}
export function Alert({
  text,
  success = false
}: {
  text?: string;
  success?: boolean;
}) {
  return text ? <div className={'ad-alert ' + (success ? 'ok' : '')} role={success ? 'status' : 'alert'}>{success ? <CheckCircle2 size={17} /> : <AlertCircle size={17} />}<span>{text}</span></div> : null;
}
export function Loading() {
  return <div className="ad-empty" role="status"><LoaderCircle className="ad-spin" size={24} /><span>Loading workspace data…</span></div>;
}
export function Empty({
  title = 'Nothing here yet',
  detail,
  children
}: {
  title?: string;
  detail?: string;
  children?: ReactNode;
}) {
  return <div className="ad-empty"><CircleDashed size={26} /><strong>{title}</strong>{detail && <span>{detail}</span>}{children}</div>;
}
export function LoadState({
  error,
  retry
}: {
  error: string;
  retry: () => void;
}) {
  return error ? <div><Alert text={error} /><button type="button" className="ad-btn" onClick={retry}>Try again</button></div> : <Loading />;
}
export function Badge({
  value
}: {
  value: string;
}) {
  return <span className={'ad-badge ' + (/^(live|approved|published|resolved|active|closed|open)$/.test(value) ? 'green' : /^(scheduled|new|review|in_review|pending|urgent|unread)$/.test(value) ? 'amber' : '')}>{pretty(value)}</span>;
}
export function SearchBox({
  value,
  onChange,
  placeholder = 'Search records'
}: {
  value: string;
  onChange: (s: string) => void;
  placeholder?: string;
}) {
  return <label className="ad-search"><Search size={17} /><input aria-label={placeholder} type="search" placeholder={placeholder} value={value} onChange={e => onChange(e.target.value)} /></label>;
}
export function Back({
  href,
  children
}: {
  href: string;
  children: ReactNode;
}) {
  return <a className="ad-back" href={href}><ArrowLeft size={15} />{children}</a>;
}
export function Field({
  label,
  children,
  wide = false,
  hint
}: {
  label: string;
  children: ReactNode;
  wide?: boolean;
  hint?: string;
}) {
  return <label className={'ad-field' + (wide ? ' wide' : '')}><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
}
export function Pager({
  page,
  total,
  onPage
}: {
  page: number;
  total: number;
  onPage: (n: number) => void;
}) {
  return <div className="ad-pager"><span>{total === 0 ? '0 records' : `${page * 25 + 1}–${Math.min(total, (page + 1) * 25)} of ${total}`}</span><div><button type="button" className="ad-icon" aria-label="Previous page" disabled={!page} onClick={() => onPage(page - 1)}><ChevronLeft size={16} /></button><button type="button" className="ad-icon" aria-label="Next page" disabled={(page + 1) * 25 >= total} onClick={() => onPage(page + 1)}><ChevronRight size={16} /></button></div></div>;
}
