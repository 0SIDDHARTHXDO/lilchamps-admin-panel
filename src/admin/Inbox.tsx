import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Archive, ChevronRight, Download, Mail, MailOpen, RefreshCw, RotateCcw, Save, ShieldCheck } from 'lucide-react';
import type { InboxRecord, InboxSummary } from '../shared/model';
import { Alert, Back, Badge, Empty, Field, Header, LoadState, Pager, SearchBox, msg, pretty, useDesk, useDirty, useLoad, when } from './common';
type Kind = InboxRecord['kind'];
const statuses = {
  admissions: ['new', 'in_review', 'contacted', 'admission_confirmed', 'closed', 'archived'],
  contact: ['new', 'in_progress', 'resolved', 'archived']
};
const route = (k: Kind) => '/admin/' + (k === 'admissions' ? 'enquiries' : 'messages');
const title = (k: Kind) => k === 'admissions' ? 'Admission enquiries' : 'Contact messages';
const nonempty = (data: Record<string, string>) => Object.fromEntries(Object.entries(data).filter(([, v]) => v !== ''));
export default function InboxDesk({
  kind,
  id
}: {
  kind: Kind;
  id?: string;
}) {
  return id ? <RecordView kind={kind} id={id} /> : <Queue kind={kind} />;
}
function Queue({
  kind
}: {
  kind: Kind;
}) {
  const {
      api,
      session
    } = useDesk(),
    url = new URLSearchParams(location.search);
  const initial = {
    q: '',
    status: url.get('status') || '',
    read: url.get('read') === 'unread' ? 'false' : '',
    classCode: '',
    from: '',
    to: ''
  };
  const [filters, setFilters] = useState(initial),
    [active, setActive] = useState(initial),
    [page, setPage] = useState(0),
    [data, setData] = useState<{
      items: InboxSummary[];
      total: number;
    } | null>(null),
    [err, setErr] = useState(''),
    [busy, setBusy] = useState(false),
    [exporting, setExport] = useState(false),
    [reason, setReason] = useState(''),
    [sending, setSending] = useState(false),
    [exportErr, setExportErr] = useState(''),
    [done, setDone] = useState('');
  const seq = useRef(0);
  const load = useCallback(async () => {
    const n = ++seq.current;
    setBusy(true);
    setErr('');
    const f = {
      ...nonempty(active),
      page: String(page + 1),
      limit: '25'
    };
    try {
      const p = '/inbox/' + kind;
      const r = active.q ? await api<{
        items: InboxSummary[];
        total: number;
      }>(p + '/query', 'POST', f) : await api<{
        items: InboxSummary[];
        total: number;
      }>(p + '?' + new URLSearchParams(f));
      if (n === seq.current) setData(r);
    } catch (e) {
      if (n === seq.current) {
        setData(null);
        setErr(msg(e));
      }
    } finally {
      if (n === seq.current) setBusy(false);
    }
  }, [api, kind, page, active]);
  useEffect(() => {
    setData(null);
    void load();
    const poll = () => {
      if (!document.hidden) void load();
    };
    const timer = window.setInterval(poll, 30000);
    document.addEventListener('visibilitychange', poll);
    return () => {
      seq.current++;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', poll);
    };
  }, [load]);
  function field(k: keyof typeof filters, v: string) {
    setFilters(f => ({
      ...f,
      [k]: v
    }));
  }
  async function exportCsv(e: FormEvent) {
    e.preventDefault();
    if (sending) return;
    setSending(true);
    setExportErr('');
    setDone('');
    try {
      const {
        status,
        classCode,
        from,
        to
      } = active;
      const blob = await api<Blob>('/admissions/export', 'POST', {
        ...nonempty({
          status,
          classCode,
          from,
          to
        }),
        reason: reason.trim()
      }, true);
      const a = document.createElement('a'),
        url = URL.createObjectURL(blob);
      a.href = url;
      a.download = 'admissions.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setReason('');
      setExport(false);
      setDone('The admissions CSV is ready in your downloads.');
    } catch (e) {
      setExportErr(msg(e));
    } finally {
      setSending(false);
    }
  }
  return <><Header eyebrow="SCHOOL OFFICE / INBOX" title={title(kind)} description={kind === 'admissions' ? 'Track family enquiries from first contact to completion.' : 'Review correspondence addressed to the school office.'}><button className="ad-btn" disabled={busy} onClick={load}><RefreshCw size={15} /> Refresh</button>{session.staff.role === 'super' && kind === 'admissions' && <button className="ad-btn" onClick={() => setExport(!exporting)}><Download size={15} /> Export CSV</button>}</Header><Alert success text={done} /><section className="ad-panel"><form className="ad-filters" onSubmit={e => {
        e.preventDefault();
        setPage(0);
        setActive({
          ...filters
        });
        setExport(false);
      }}><SearchBox value={filters.q} onChange={v => field('q', v)} placeholder="Exact reference, email or phone" /><Field label="Status"><select value={filters.status} onChange={e => field('status', e.target.value)}><option value="">All statuses</option>{statuses[kind].map(s => <option key={s} value={s}>{pretty(s)}</option>)}</select></Field><Field label="Read state"><select value={filters.read} onChange={e => field('read', e.target.value)}><option value="">All records</option><option value="false">Unread</option><option value="true">Read</option></select></Field>{kind === 'admissions' && <Field label="Enquiry topic or class"><input value={filters.classCode} maxLength={90} onChange={e => field('classCode', e.target.value)} placeholder="All enquiry topics" /></Field>}<Field label="Received from"><input type="date" value={filters.from} max={filters.to || undefined} onChange={e => field('from', e.target.value)} /></Field><Field label="Received to"><input type="date" value={filters.to} min={filters.from || undefined} onChange={e => field('to', e.target.value)} /></Field><button className="ad-btn primary">Apply filters</button><button className="ad-btn" type="button" onClick={() => {
          const f = {
            q: '',
            status: '',
            read: '',
            from: '',
            to: '',
            classCode: ''
          };
          setActive(f);
          setFilters(f);
          setPage(0);
          setExport(false);
        }}>Clear</button></form>{exporting && <form className="ad-inset ad-stack" onSubmit={exportCsv}><h3>Export admissions</h3><p>Uses applied status, class and UTC date filters. Default range: last 30 days. Maximum: 90 days and 500 records. Private notes and messages are excluded.</p>{(active.q || active.read) && <Alert text="Clear search and read-state filters before exporting; these filters are not supported for downloads." />}<Field label="Reason for export" hint="Use an operational reason, not family details."><input required maxLength={200} value={reason} onChange={e => setReason(e.target.value)} /></Field><Alert text={exportErr} /><button className="ad-btn primary" disabled={sending || !!active.q || !!active.read || !reason.trim()}>{sending ? 'Preparing…' : 'Download filtered CSV'}</button></form>}<div className="ad-panelhead"><h2>Office records</h2><span className="ad-count">{data?.total ?? '—'}</span></div>{!data ? <LoadState error={err} retry={load} /> : <>{data.items.length ? data.items.map(r => <a className="ad-row" key={r.id} href={route(kind) + '/' + encodeURIComponent(r.id)}><span className="ad-tile">{r.read ? <MailOpen size={17} /> : <Mail size={17} />}</span><div className="grow"><strong>{r.reference}</strong><small>{when(r.receivedAt)} · {r.read ? 'Read' : 'Unread'}</small></div><Badge value={r.status} /><ChevronRight size={15} /></a>) : <Empty title="No matching records" detail="Try a different filter or check again after a new submission." />}<Pager page={page} total={data.total} onPage={setPage} /></>}</section></>;
}
function RecordView({
  kind,
  id
}: {
  kind: Kind;
  id: string;
}) {
  const {
      api
    } = useDesk(),
    path = '/inbox/' + kind + '/' + encodeURIComponent(id);
  const {
    data,
    setData,
    error,
    load
  } = useLoad<{
    item: InboxRecord;
  }>(path);
  const [note, setNote] = useState(''),
    [status, setStatus] = useState(''),
    [err, setErr] = useState(''),
    [ok, setOk] = useState(''),
    [busy, setBusy] = useState(false);
  useDirty(!!note || !!status);
  const item = data?.item;
  async function patch(fields: Record<string, string | boolean>) {
    if (!item || busy) return;
    setBusy(true);
    setErr('');
    setOk('');
    try {
      const r = await api<{
        item: InboxRecord;
      }>(path, 'PATCH', {
        ...fields,
        expectedRev: item.rev
      });
      setData(r);
      if ('note' in fields) setNote('');
      setStatus('');
      setOk('Office record updated.');
    } catch (e) {
      setErr(msg(e));
    } finally {
      setBusy(false);
    }
  }
  return <><Back href={route(kind)}>{title(kind)}</Back>{!item ? <LoadState error={error} retry={load} /> : <><Header eyebrow={'OFFICE RECORD / ' + pretty(kind)} title={item.reference} description={'Received ' + when(item.receivedAt)}><Badge value={item.status} /></Header><Alert text={err} />{err && <button className="ad-btn" onClick={load}>Reload latest record</button>}<Alert success text={ok} /><div className="ad-split"><section className="ad-panel ad-pad ad-stack"><div className="ad-kicker">{kind === 'admissions' ? 'ENQUIRY DETAILS' : 'MESSAGE DETAILS'}</div><h2>{item.name}</h2>
          {kind === 'admissions' && <p>{item.status === 'admission_confirmed' ? 'The office has marked admission as confirmed.' : 'A parent or guardian sent this enquiry. The enquiry itself does not confirm a place.'}</p>}
          <dl className="ad-facts">
            {item.phone && <div><dt>{kind === 'admissions' ? 'Guardian phone' : 'Phone'}</dt><dd><a href={'tel:' + item.phone}>{item.phone}</a></dd></div>}
            {item.email && <div><dt>Email</dt><dd><a href={'mailto:' + item.email}>{item.email}</a></dd></div>}
            {item.classCode && <div><dt>Enquiry topic or class</dt><dd>{item.classCode}</dd></div>}
            {item.subject && <div><dt>Subject</dt><dd>{item.subject}</dd></div>}
            <div><dt>Privacy consent</dt><dd>{item.consent === true ? 'Agreed to be contacted about this ' + (kind === 'admissions' ? 'enquiry.' : 'message.') : 'Not recorded'}</dd></div>
            <div><dt>Notice version</dt><dd>{item.consentVersion || 'Not recorded'}</dd></div>
            <div><dt>Consent recorded (UTC)</dt><dd>{item.consentAt ? <time dateTime={item.consentAt}>{item.consentAt}</time> : 'Not recorded separately'}</dd></div>
          </dl><h3>Message</h3><p className="ad-prose">{item.message || 'No message supplied.'}</p><button className="ad-btn" disabled={busy} onClick={() => patch({
            read: !item.read
          })}>{item.read ? <Mail size={15} /> : <MailOpen size={15} />}Mark as {item.read ? 'unread' : 'read'}</button></section><section className="ad-panel ad-pad ad-stack"><div className="ad-kicker">WORKFLOW</div><h2>Office follow-up</h2>{item.status !== 'archived' && <Field label="Follow-up status"><select value={status || item.status} onChange={e => setStatus(e.target.value === item.status ? '' : e.target.value)}>{statuses[kind].filter(s => s !== 'archived').map(s => <option key={s} value={s}>{pretty(s)}</option>)}</select></Field>}<Field label="Private note" hint="Visible only to authorized office staff; never sent to the family."><textarea rows={4} maxLength={1500} value={note} onChange={e => setNote(e.target.value)} /></Field><div className="ad-actions"><button className="ad-btn primary" disabled={busy || !status && !note.trim()} onClick={() => patch({
              ...(status ? {
                status
              } : {}),
              ...(note.trim() ? {
                note: note.trim()
              } : {})
            })}><Save size={15} /> Save update</button><button className="ad-btn" disabled={busy || !!status || !!note.trim()} onClick={() => {
              const restore = item.status === 'archived';
              if (confirm(restore ? 'Restore this record to its previous status?' : 'Archive this office record? It can be restored later.')) void patch({
                status: restore ? 'restore' : 'archived'
              });
            }}>{item.status === 'archived' ? <RotateCcw size={15} /> : <Archive size={15} />} {item.status === 'archived' ? 'Restore' : 'Archive'}</button></div></section></div><section className="ad-panel"><div className="ad-panelhead"><h2>Private notes</h2><ShieldCheck size={17} /></div>{item.notes?.length ? [...item.notes].reverse().map((n, i) => <div className="ad-row" key={i}><div><strong>{n.author}</strong><small>{when(n.at)}</small><p className="ad-prose">{n.text}</p></div></div>) : <Empty title="No private notes yet" />}</section></>}</>;
}
