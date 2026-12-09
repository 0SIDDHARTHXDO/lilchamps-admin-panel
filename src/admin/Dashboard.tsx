import { ArrowRight, ArrowUpRight, CalendarClock, FileText, Files, Images, Inbox, Mail, Newspaper, PanelsTopLeft, RefreshCw, ShieldCheck } from 'lucide-react';
import { Badge, Empty, Header, LoadState, pretty, useDesk, useLoad, when } from './common';
type Recent = {
  id?: string;
  target?: string;
  title?: string;
  action?: string;
  actor?: string;
  at?: string;
  updatedAt?: string;
  state?: string;
  kind?: string;
  reference?: string;
  receivedAt?: string;
  status?: string;
};
type Data = {
  asOf: string;
  counts: Partial<Record<string, number>>;
  recent: Recent[];
  recentEnquiries?: Recent[];
};
const metrics = [['admissions', 'Admission enquiries', 'enquiries', Inbox, 'office'], ['newAdmissions', 'New enquiries', 'enquiries?status=new', Inbox, 'office'], ['contact', 'Contact messages', 'messages', Mail, 'office'], ['unreadContact', 'Unread messages', 'messages?read=unread', Mail, 'office'], ['drafts', 'Private drafts', 'content?state=draft', FileText, 'edit'], ['published', 'Published content', 'content?state=published', Newspaper, 'edit'], ['scheduled', 'Scheduled releases', 'content?state=scheduled', CalendarClock, 'edit'], ['albums', 'Published albums', 'albums?state=published', PanelsTopLeft, 'asset'], ['media', 'Media assets', 'media', Images, 'asset']] as const;
export default function Dashboard() {
  const {
    session: {
      staff
    }
  } = useDesk();
  const {
    data,
    error,
    load,
    loading
  } = useLoad<Data>('/dashboard');
  const office = ['super', 'admission'].includes(staff.role),
    edit = ['super', 'content'].includes(staff.role),
    asset = staff.role !== 'admission';
  return <><Header eyebrow="WORKSPACE / OVERVIEW" title="Office dashboard" description="An overview of your queues, publications and recent work."><button className="ad-btn" disabled={loading} onClick={load}><RefreshCw size={15} /> Refresh</button></Header>{!data ? <LoadState error={error} retry={load} /> : <><div className="ad-lead"><div><div className="ad-kicker">YOUR DESK</div><h2>Welcome back, {staff.name.split(' ')[0]}.</h2><p>{office ? 'Review new enquiries and keep office correspondence up to date.' : edit ? 'Prepare the next update and review what is live on the school website.' : 'Prepare accessible images and albums for independent review.'}</p><a href={'/admin/' + (office ? 'enquiries' : edit ? 'content' : 'media')}>{office ? 'Open enquiries' : edit ? 'Open content desk' : 'Open media library'}<ArrowRight size={16} /></a></div><div className="ad-lead-mark" aria-hidden="true"><Files size={56} strokeWidth={1} /></div></div><div className="ad-sectionhead"><h2>At a glance</h2><small>As of {when(data.asOf)}</small></div><div className="ad-metrics">{metrics.filter(m => m[4] === 'office' ? office : asset).map(([k, label, path, Icon]) => <a key={k} href={'/admin/' + (staff.role === 'media' ? path.replace(/^content/, 'albums') : path)}><span className="ad-metric-head"><Icon size={17} /><ArrowUpRight size={14} /></span><strong>{typeof data.counts?.[k] === 'number' ? data.counts[k] : 'Unavailable'}</strong><span>{label}</span></a>)}</div><div className="ad-split">{Array.isArray(data.recent) && <section className="ad-panel"><div className="ad-panelhead"><h2>Recent activity</h2><ShieldCheck size={17} /></div>{(data.recent || []).length ? data.recent.slice(0, 7).map((r, i) => <div className="ad-row" key={r.id || i}><div><strong>{r.title || pretty(r.action?.replace(/\./g, ' ')) || 'Workspace update'}</strong><small>{r.actor || pretty(r.kind)} · {when(r.at || r.updatedAt)}</small></div>{r.state && <Badge value={r.state} />}</div>) : <Empty title="No recent activity" detail="Authorized workspace changes will appear here." />}</section>}{office && <section className="ad-panel"><div className="ad-panelhead"><h2>Latest enquiries</h2><a href="/admin/enquiries" aria-label="See all enquiries"><ArrowUpRight size={17} /></a></div>{data.recentEnquiries?.length ? data.recentEnquiries.slice(0, 7).map((r, i) => <a className="ad-row" href={'/admin/enquiries' + (r.id || r.reference ? '/' + encodeURIComponent(r.id || r.reference || '') : '')} key={r.id || i}><div><strong>{r.reference}</strong><small>{when(r.receivedAt)}</small></div><Badge value={r.status || 'new'} /></a>) : <Empty title="No enquiries yet" detail="New admission references will appear here." />}</section>}</div></>}</>;
}
