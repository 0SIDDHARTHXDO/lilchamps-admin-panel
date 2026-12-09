import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { ArrowDown, ArrowUp, BookOpen, ChevronRight, Eye, FileText, History, Monitor, Plus, RefreshCw, Save, Smartphone, Trash2 } from 'lucide-react';
import type { Draft, Item, Kind } from '../shared/model';
import { Alert, ApiError, Back, Badge, Empty, Field, Header, LoadState, Pager, SearchBox, groups, kindPaths, msg, officeTimeZone, pretty, useDesk, useDirty, useLoad, when } from './common';
import { AssetField, privateImage } from './AssetField';
const keys = Object.keys(groups) as Kind[];
const noPhotos: NonNullable<Item['images']> = [];
const base = (k?: Kind) => '/admin/' + (k ? kindPaths[k] : 'content');
type Version = {
  version: number;
  rev: number;
  at: string;
  action: string;
  actor: string;
  item: Item;
};
const blank = (kind: Kind): Item => ({
  id: '',
  kind,
  title: '',
  summary: '',
  body: '',
  date: '',
  slug: '',
  category: '',
  image: ''
});
const fields = (d: Draft): Item => {
  const {
    rev,
    state,
    liveRev,
    updatedAt,
    ...rest
  } = d;
  return rest;
};
const slugify = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 120);
function localTime(iso?: string) {
  if (!iso) return '';
  const d = new Date(iso);
  return isNaN(+d) ? '' : new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
export default function ContentDesk({
  kind,
  id,
  view
}: {
  kind?: Kind;
  id?: string;
  view?: string;
}) {
  if (id === 'new' && !view) {
    const requested = new URLSearchParams(location.search).get('kind');
    return <Editor initialKind={kind || keys.find(k => k === requested) || 'notice'} />;
  }
  return id ? <SavedDraft id={id} kind={kind} view={view} /> : <ContentList kind={kind} />;
}
function ContentList({ kind }: { kind?: Kind }) {
  const state = useLoad<{ items: Draft[] }>('/content');
  return state.data ? <Collection rows={state.data.items} kind={kind} reload={state.load} /> : <><Header eyebrow="PUBLISHING" title={kind ? groups[kind] : 'Content desk'} /><LoadState error={state.error} retry={state.load} /></>;
}
function SavedDraft({ id, kind, view }: { id: string; kind?: Kind; view?: string }) {
  const { session } = useDesk();
  const state = useLoad<{ item: Draft }>('/content/' + encodeURIComponent(id));
  if (!state.data) return <><Back href={base(kind)}>Back to content</Back><LoadState error={state.error} retry={state.load} /></>;
  const d = state.data.item;
  if (!d || (kind && kind !== d.kind)) return <Empty title="Content not found" detail="It may have been removed or be outside your role."><Back href={base(kind)}>Back to content</Back></Empty>;
  if (d.kind === 'page' && d.slug === 'privacy' && session.staff.role !== 'super') return <Empty title="Restricted policy page" detail="Only a super administrator can change the published privacy notice."><Back href={base('page')}>Back to pages</Back></Empty>;
  return <Editor initialKind={d.kind} source={d} initialView={view} />;
}
function Collection({
  rows,
  kind,
  reload
}: {
  rows: Draft[];
  kind?: Kind;
  reload: () => void;
}) {
  const qp = new URLSearchParams(location.search);
  const [q, setQ] = useState(''),
    [filter, setFilter] = useState<Kind | ''>(kind || ''),
    [state, setState] = useState(qp.get('state') || ''),
    [page, setPage] = useState(0);
  const match = useMemo(() => rows.filter(r => (!filter || filter === r.kind) && (!state || r.state === state || state === 'published' && !!r.liveRev) && [r.title, r.slug, r.category].join(' ').toLowerCase().includes(q.toLowerCase())).sort((a, b) => a.kind === 'section' && b.kind === 'section' ? (a.position ?? 0) - (b.position ?? 0) : (b.updatedAt || '').localeCompare(a.updatedAt || '')), [rows, filter, state, q]);
  useEffect(() => setPage(0), [q, filter, state]);
  return <><Header eyebrow="PUBLISHING / COLLECTIONS" title={kind ? groups[kind] : 'Content desk'} description="Prepare private drafts, review changes and manage what is public."><a className="ad-btn primary" href={base(kind || filter || 'notice') + '/new'}><Plus size={16} /> New {pretty(kind || filter || 'notice').toLowerCase()}</a></Header>{!kind && <div className="ad-kindlinks">{keys.map(k => <a key={k} href={base(k)}>{groups[k]} <ChevronRight size={13} /></a>)}</div>}<section className="ad-panel"><div className="ad-filters"><SearchBox value={q} onChange={setQ} placeholder="Search title, slug or category" />{!kind && <Field label="Collection"><select value={filter} onChange={e => setFilter(e.target.value as Kind | '')}><option value="">All collections</option>{keys.map(k => <option value={k} key={k}>{groups[k]}</option>)}</select></Field>}<Field label="Publication state"><select value={state} onChange={e => setState(e.target.value)}><option value="">All states</option>{['draft', 'published', 'scheduled', 'expired', 'archived'].map(s => <option key={s} value={s}>{pretty(s)}</option>)}</select></Field><button className="ad-icon" aria-label="Refresh content" onClick={reload}><RefreshCw size={16} /></button></div><div className="ad-panelhead"><h2>{kind ? groups[kind] : 'All content'}</h2><span className="ad-count">{match.length}</span></div>{match.length ? match.slice(page * 25, (page + 1) * 25).map(i => <a className="ad-row" key={i.id} href={base(i.kind) + '/' + encodeURIComponent(i.id)}><span className="ad-tile"><FileText size={18} /></span><div className="grow"><strong>{i.title}</strong><small>{pretty(i.kind)} · Revision {i.rev}{i.liveRev ? ` · Live v${i.liveRev}` : ''}</small></div><Badge value={i.state} /><ChevronRight size={15} /></a>) : <Empty title="No matching content" detail="Change your filters or create a private draft." />}<Pager total={match.length} page={page} onPage={setPage} /></section></>;
}
function Editor({
  source,
  initialKind,
  initialView
}: {
  source?: Draft;
  initialKind: Kind;
  initialView?: string;
}) {
  const {
    api,
    session,
    replaceAddress
  } = useDesk();
  const [saved, setSaved] = useState<Draft | null>(source || null),
    [form, setForm] = useState<Item>(source ? fields(source) : blank(initialKind)),
    [tab, setTab] = useState(initialView || 'edit'),
    [phone, setPhone] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [ok, setOk] = useState(''),
    [schedule, setSchedule] = useState(''),
    [history, setVersions] = useState<Version[] | null>(null),
    [version, setVersion] = useState(0),
    [conflict, setConflict] = useState(false),
    [auto, setAuto] = useState(false),
    [histError, setHistError] = useState('');
  const lock = useRef(false), mounted = useRef(false);
  useLayoutEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const baseline = useMemo(() => JSON.stringify(saved ? fields(saved) : blank(initialKind)), [saved, initialKind]);
  const dirty = useMemo(() => JSON.stringify(form) !== baseline, [form, baseline]);
  useDirty(dirty);
  const set = <K extends keyof Item,>(k: K, v: Item[K]) => {
    setForm(f => ({
      ...f,
      [k]: v
    }));
    setOk('');
  };
  const timezone = officeTimeZone,
    mayPublish = session.staff.role !== 'media';
  const path = saved ? '/content/' + encodeURIComponent(saved.id) : '';
  async function versions() {
    if (!path) return;
    setHistError('');
    try {
      const r = await api<{
        versions: Version[];
      }>(path + '/history');
      setVersions(r.versions);
    } catch (e) {
      setHistError(msg(e));
    }
  }
  useEffect(() => {
    if (tab === 'history' || conflict) void versions();
  }, [tab, path, saved?.rev, conflict]);
  function adopt(d: Draft) {
    setForm(fields(d));
    setSaved(d);
    setConflict(false);
    setVersions(null);
  }
  async function save(e?: FormEvent) {
    e?.preventDefault();
    if (lock.current || conflict) return;
    lock.current = true;
    setBusy(true);
    setError('');
    setOk('');
    try {
      const {
        id,
        kind,
        ...rest
      } = form;
      if (!form.title.trim() || !/^([a-z0-9]+-)*[a-z0-9]+$/.test(form.slug)) throw Error('Enter a title and a URL slug using lowercase letters, numbers and hyphens.');
      if (form.endDate && form.date && form.endDate < form.date) throw Error('The end date must not be earlier than the start date.');
      const r = await api<{
        item: Draft;
      }>(saved ? path : '/content', saved ? 'PATCH' : 'POST', saved ? {
        ...rest,
        expectedRev: saved.rev
      } : {
        kind,
        ...rest
      });
      adopt(r.item);
      if (!saved && mounted.current) replaceAddress(base(kind) + '/' + encodeURIComponent(r.item.id));
      setOk('Private draft saved. The live website has not changed.');
    } catch (e) {
      setError(msg(e));
      if (e instanceof ApiError && e.status === 409 && e.code === 'CONFLICT') setConflict(true);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  useEffect(() => {
    if (!auto || !dirty || busy || conflict || !saved || !form.title || !form.slug || tab !== 'edit' || error) return;
    const t = window.setTimeout(() => void save(), 2500);
    return () => clearTimeout(t);
  }, [auto, form, saved, busy, dirty, conflict, tab, error]);
  async function action(a: string, v?: number) {
    if (!saved || dirty || busy || lock.current) return;
    const time = a === 'schedule' ? new Date(schedule) : null;
    if (time && (!Number.isFinite(+time) || +time <= Date.now())) {
      setError('Choose a future release time.');
      return;
    }
    const prompts: Record<string, string> = {
      publish: `Publish “${form.title}” to the school website now?`,
      schedule: `Schedule “${form.title}” for ${time?.toLocaleString()} (${timezone})?`,
      unpublish: 'Remove the live release and cancel any scheduled release?',
      archive: 'Archive this content and remove its public release?',
      restore: `Restore ${v ? 'version ' + v : 'this item'} as a new private draft?`
    };
    if (!confirm(prompts[a])) return;
    lock.current = true;
    setBusy(true);
    setError('');
    setOk('');
    try {
      const r = await api<{
        item: Draft;
      }>(path + '/actions/' + a, 'POST', {
        expectedRev: saved.rev,
        ...(time ? {
          publishAt: time.toISOString()
        } : {}),
        ...(v ? {
          version: v
        } : {})
      });
      adopt(r.item);
      setOk(a === 'restore' ? 'Version restored as a new private draft.' : `Action completed: ${pretty(a)}.`);
    } catch (e) {
      setError(msg(e));
      if (e instanceof ApiError && e.status === 409 && e.code === 'CONFLICT') setConflict(true);
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }
  const text = (k: 'category' | 'title' | 'slug' | 'summary' | 'body' | 'href' | 'motion' | 'videoId', label: string, max: number, lines = 0) => <Field label={label} wide={!!lines}>{lines ? <textarea rows={lines} maxLength={max} value={form[k] || ''} onChange={e => set(k, e.target.value)} /> : <input required={k === 'title' || k === 'slug'} maxLength={max} {...k === 'slug' ? {
      pattern: '[a-z0-9]+(-[a-z0-9]+)*'
    } : {}} value={form[k] || ''} onChange={e => {
      const val = e.target.value;
      if (k === 'title' && !saved && (!form.slug || form.slug === slugify(form.title))) setForm(f => ({
        ...f,
        title: val,
        slug: slugify(val)
      }));else set(k, val);
    }} />}</Field>;
  const preset = (key: 'category' | 'motion', label: string, options: string[]) => {
    const value = form[key] || '';
    return <Field label={label}><select value={value} onChange={e => set(key, e.target.value)}><option value="">Default</option>{Array.from(new Set([...options, ...(value ? [value] : [])])).map(o => <option key={o} value={o}>{pretty(o)}</option>)}</select></Field>;
  };
  const updateAlbum = useCallback((images: NonNullable<Item['images']>) => {
    setForm(f => ({ ...f, images }));
    setOk('');
  }, []);
  const check = (k: 'surfaces', v: string, yes: boolean) => set(k, yes ? [...(form[k] || []), v] : (form[k] || []).filter(s => s !== v));
  const hero = privateImage(form.image);
  const versionsList = history || [];
  const compare = versionsList.find(v => v.version === version) || versionsList.find(v => v.version === saved?.liveRev) || versionsList[0];
  return <><Back href={base(initialKind)}>{groups[initialKind]}</Back><Header eyebrow={'EDITORIAL / ' + pretty(initialKind)} title={saved ? form.title || saved.title : 'New ' + pretty(initialKind).toLowerCase()} description={saved ? `Revision ${saved.rev} · ${saved.liveRev ? 'Live revision ' + saved.liveRev : 'No live revision'}` : 'Start with a private draft. Publishing is a separate step.'}>{saved && <Badge value={saved.state} />}</Header><Alert text={error} /><Alert success text={ok} />{conflict && <div className="ad-note ad-stack"><strong>Review the latest saved version</strong><p>Your unsaved input is still here. Compare it in History, or explicitly discard it and load the latest revision.</p><div className="ad-actions"><button className="ad-btn" onClick={() => setTab('history')}>Compare versions</button><button className="ad-btn" onClick={async () => {
          if (!confirm('Discard your local edits and load the latest draft?')) return;
          try {
            const { item } = await api<{ item: Draft }>(path);
            adopt(item);
            setError('');
          } catch (e) {
            setError(msg(e));
          }
        }}>Load latest draft</button></div></div>}<div className="ad-tabs">{[['edit', 'Editor', FileText], ['preview', 'Private preview', Eye], ['history', 'Version history', History]].map(([id, label, IconRaw]) => {
        const key = id as string,
          Icon = IconRaw as typeof FileText;
        return <button key={key} aria-pressed={tab === key} disabled={key === 'history' && !saved} onClick={() => setTab(key)}><Icon size={15} />{label as string}</button>;
      })}</div>
 {tab === 'edit' ? <form className="ad-panel ad-pad ad-stack" onSubmit={save}><div className="ad-sectionhead"><h2>Draft details</h2><small>{dirty ? 'Unsaved changes' : saved ? 'Saved private revision' : 'Not saved yet'}</small></div><fieldset disabled={busy}><div className="ad-formgrid">{text('title', 'Title', 180)}{text('slug', 'URL slug', 120)}{form.kind === 'section' ? preset('category', 'Homepage section type', ['pathways', 'journal', 'feature', 'admission', 'notices', 'events', 'albums', 'videos', 'achievements', 'faculty', 'testimonials', 'principal-message', 'contact-info', 'enquiry-form']) : text('category', form.kind === 'faculty' ? 'Department / category' : 'Category', 100)}<Field label={form.kind === 'event' ? 'Start date' : 'Editorial date'}><input type="date" value={form.date} onChange={e => set('date', e.target.value)} /></Field>{text('summary', 'Summary', 3000, 3)}{text('body', form.kind === 'video' ? 'Description and transcript' : 'Body text', 24000, 8)}<AssetField label={form.kind === 'album' ? 'Album cover' : 'Featured image'} scope={form.kind} value={form.image} onChange={v => set('image', v)} />{form.kind === 'event' && <Field label="End date"><input type="date" min={form.date} value={form.endDate || ''} onChange={e => set('endDate', e.target.value)} /></Field>}{form.kind === 'video' && text('videoId', 'YouTube video ID (11 characters)', 11)}{['section', 'faculty', 'testimonial', 'achievement'].includes(form.kind) && <Field label="Display order" hint="Lower positions appear first."><input type="number" min={0} max={100000} value={form.position ?? 0} onChange={e => set('position', Number(e.target.value))} /></Field>}{form.kind === 'section' && <>{text('href', 'Destination on school website', 240)}{preset('motion', 'Motion preset', ['none', 'fade', 'slide', 'zoom', 'reveal', 'parallax'])}</>}{form.kind === 'notice' && <><Field label="Priority"><select value={form.priority || 'normal'} onChange={e => set('priority', e.target.value as Item['priority'])}>{['normal', 'important', 'urgent'].map(s => <option key={s} value={s}>{pretty(s)}</option>)}</select></Field><Field label={'Expiry (' + timezone + ')'}><input type="datetime-local" value={localTime(form.expiresAt)} onChange={e => set('expiresAt', e.target.value ? new Date(e.target.value).toISOString() : '')} /></Field><div className="ad-field wide"><span>Notice surfaces</span><div className="ad-checkgrid">{['detail', 'list', 'banner', 'ticker', 'popup'].map(v => <label key={v}><input type="checkbox" checked={(form.surfaces || []).includes(v)} onChange={e => check('surfaces', v, e.target.checked)} />{pretty(v)}</label>)}<label><input type="checkbox" checked={!!form.pinned} onChange={e => set('pinned', e.target.checked)} />Pinned</label></div></div><div className="ad-field wide"><span>Attachments</span>{(form.attachments || []).map((u, i) => <div className="ad-row" key={i}><span>{u}</span><button className="ad-icon" type="button" aria-label="Remove attachment" onClick={() => set('attachments', form.attachments?.filter((_, j) => j !== i))}><Trash2 size={15} /></button></div>)}<AssetField label="Add an approved image attachment" scope="notice" value="" onChange={u => {
                if (u && !form.attachments?.includes(u)) set('attachments', [...(form.attachments || []), u]);
              }} /></div></>}{form.kind === 'album' && <AlbumFields items={form.images || noPhotos} change={updateAlbum} />}</div></fieldset><div className="ad-actions"><button className="ad-btn primary" disabled={busy || conflict || !dirty && !!saved}><Save size={15} />{busy ? 'Saving…' : 'Save draft'}</button>{saved && <label className="ad-inlinecheck"><input type="checkbox" checked={auto} onChange={e => setAuto(e.target.checked)} />Autosave private edits</label>}</div></form> : tab === 'preview' ? <section className="ad-panel ad-pad ad-stack"><div className="ad-sectionhead"><div className="ad-kicker">PRIVATE PREVIEW · NOT A PUBLIC LINK</div><button className="ad-btn" onClick={() => setPhone(!phone)}>{phone ? <Monitor size={15} /> : <Smartphone size={15} />} {phone ? 'Desktop view' : 'Phone view'}</button></div><article className={'ad-preview ' + (phone ? 'phone' : '')}><div className="ad-kicker">{form.category || pretty(form.kind)} {form.date && ' / ' + form.date}</div><h2>{form.title || 'Untitled draft'}</h2><p className="ad-deck">{form.summary}</p>{hero && <img decoding="async" src={hero} alt="" />}<p className="ad-prose">{form.body || 'No body text yet.'}</p>{form.images?.map((i, n) => <figure key={n}>{privateImage(i.src) && <img loading="lazy" decoding="async" alt={i.alt} src={privateImage(i.src)} />}<figcaption>{i.caption || i.alt}</figcaption></figure>)}{form.kind === 'notice' && <div className="ad-note">{pretty(form.priority || 'normal')} · {form.surfaces?.join(', ') || 'No optional surfaces selected'}</div>}</article></section> : <section className="ad-panel ad-pad ad-stack"><h2>Version history</h2>{!history ? <LoadState error={histError} retry={versions} /> : <><Field label="Compare a saved version with your editor"><select value={compare?.version || ''} onChange={e => setVersion(Number(e.target.value))}>{versionsList.map(v => <option key={v.version} value={v.version}>Version {v.version} · {pretty(v.action)} · {when(v.at)}{saved?.liveRev === v.version ? ' · Live' : ''}</option>)}</select></Field>{compare && <><small>{compare.actor} · {when(compare.at)}</small>{(Object.keys(compare.item) as (keyof Item)[]).concat(Object.keys(form) as (keyof Item)[]).filter((k, i, a) => a.indexOf(k) === i && JSON.stringify(compare.item[k]) !== JSON.stringify(form[k])).map(k => <details key={k} className="ad-diff"><summary>{pretty(k)} changed</summary><small>Version {compare.version}</small><p className="ad-prose">{typeof compare.item[k] === 'string' ? String(compare.item[k]) : JSON.stringify(compare.item[k]) || 'Not set'}</p><small>In editor</small><p className="ad-prose">{typeof form[k] === 'string' ? String(form[k]) : JSON.stringify(form[k]) || 'Not set'}</p></details>)}{JSON.stringify(compare.item) === JSON.stringify(form) && <div className="ad-note">This version matches the editor.</div>}<button className="ad-btn" disabled={busy || dirty || conflict} onClick={() => action('restore', compare.version)}><History size={15} /> Restore as new draft</button></>}</>}</section>}
 {saved && tab !== 'history' && <section className="ad-panel ad-pad ad-stack"><div className="ad-kicker">RELEASE CONTROLS</div><h2>Publication</h2><p>{dirty ? 'Save your changes before taking a release action.' : !mayPublish ? 'Your role prepares albums. A content manager or administrator must release them.' : 'Only confirmed actions change the public release.'}</p>{mayPublish && <fieldset disabled={busy || dirty || conflict}><div className="ad-stack">{saved.state !== 'archived' && <><div className="ad-actions"><button className="ad-btn primary" onClick={() => action('publish')}><BookOpen size={15} /> Publish now</button>{(saved.liveRev || saved.state === 'scheduled') && <button className="ad-btn" onClick={() => action('unpublish')}>{saved.state === 'scheduled' ? 'Cancel schedule / unpublish' : 'Unpublish'}</button>}<button className="ad-btn" onClick={() => action('archive')}>Archive</button></div><div className="ad-inlineform"><Field label={'Schedule release (' + timezone + ')'}><input type="datetime-local" value={schedule} onChange={e => setSchedule(e.target.value)} /></Field><button className="ad-btn" disabled={!schedule} onClick={() => action('schedule')}>Schedule</button></div>{saved.state === 'scheduled' && <small>Scheduled for {when(saved.publishAt)}</small>}</>}{saved.state === 'archived' && <button className="ad-btn" onClick={() => action('restore')}>Restore draft</button>}</div></fieldset>}</section>}</>;
}
const AlbumFields = memo(function AlbumFields({
  items,
  change
}: {
  items: NonNullable<Item['images']>;
  change: (v: NonNullable<Item['images']>) => void;
}) {
  function move(i: number, j: number) {
    const copy = [...items];
    [copy[i], copy[j]] = [copy[j], copy[i]];
    change(copy);
  }
  return <div className="ad-field wide"><span>Album photographs</span>{items.map((img, i) => <div className="ad-inset ad-stack" key={i}><strong>Photograph {i + 1}</strong><AssetField label="Photograph" scope="album" value={img.src} onChange={src => change(items.map((v, j) => i === j ? {
        ...v,
        src
      } : v))} /><Field label="Alternative text"><input required maxLength={300} value={img.alt} onChange={e => change(items.map((v, j) => i === j ? {
          ...v,
          alt: e.target.value
        } : v))} /></Field><Field label="Caption"><input maxLength={600} value={img.caption || ''} onChange={e => change(items.map((v, j) => i === j ? {
          ...v,
          caption: e.target.value
        } : v))} /></Field><div className="ad-actions"><button type="button" className="ad-icon" aria-label="Move photo up" disabled={!i} onClick={() => move(i, i - 1)}><ArrowUp size={15} /></button><button type="button" className="ad-icon" aria-label="Move photo down" disabled={i === items.length - 1} onClick={() => move(i, i + 1)}><ArrowDown size={15} /></button><button type="button" className="ad-btn" onClick={() => change(items.filter((_, j) => i !== j))}>Remove photo</button></div></div>)}<button type="button" className="ad-btn" disabled={items.length >= 100} onClick={() => change([...items, {
      src: '',
      alt: ''
    }])}><Plus size={15} /> Add photograph</button></div>;
});
