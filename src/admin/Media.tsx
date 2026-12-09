import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ChevronRight, Image as ImageIcon, RefreshCw, Upload, X } from 'lucide-react';
import { Alert, Back, Badge, Empty, Field, Header, LoadState, SearchBox, msg, pretty, safeImage, useDesk, useDirty, useLoad, when } from './common';
import type { Asset } from './AssetField';
import { SuppliedPhotos } from './SuppliedPhotos';
import { serverPasswordAuth } from './Auth';
const uploadLimitMiB = serverPasswordAuth ? 4 : 8;
import type { Draft } from '../shared/model';
type Page = {
  items: Asset[];
  nextCursor?: string;
};
type UploadEntry = {
  id: string;
  file: File;
  alt: string;
  caption: string;
  folder: string;
  state: 'ready' | 'sending' | 'failed' | 'done';
  error: string;
  progress: number;
  result?: {
    assetId: string;
    stage: string;
  };
};
const scopes = ['hero', 'album', 'notice', 'event', 'page', 'faculty', 'achievement', 'testimonial', 'section', 'video', 'logo'];
const stages = ['quarantine', 'processing', 'review', 'approved', 'rejected', 'failed', 'withdrawn'];
export default function MediaDesk({
  id
}: {
  id?: string;
}) {
  return id ? <Detail id={id} /> : <Library />;
}
function Library() {
  const {
      api,
      session
    } = useDesk(),
    ingest = session.staff.role !== 'content';
  const r = useLoad<Page>('/media'),
    [next, setNext] = useState<Page | null>(null),
    [err, setErr] = useState(''),
    [more, setMore] = useState(false),
    [q, setQ] = useState(''),
    [filter, setFilter] = useState(''),
    [show, setShow] = useState(false);
  const result = next || r.data;
  const items = (result?.items || []).filter(i => (!filter || i.stage === filter) && [i.alt, i.folder, i.caption, i.id].join(' ').toLowerCase().includes(q.toLowerCase()));
  async function refresh() {
    setNext(null);
    setErr('');
    await r.load();
  }
  async function loadMore() {
    if (!result?.nextCursor || more) return;
    setMore(true);
    setErr('');
    try {
      const p = await api<Page>('/media?cursor=' + encodeURIComponent(result.nextCursor));
      setNext({
        items: [...result.items, ...p.items],
        nextCursor: p.nextCursor
      });
    } catch (e) {
      setErr(msg(e));
    } finally {
      setMore(false);
    }
  }
  return <><Header eyebrow="PUBLISHING / ASSETS" title="Media library" description="Prepare school photographs, review usage rights and manage approved images."><button className="ad-btn" onClick={refresh} disabled={r.loading || more}><RefreshCw size={15} /> Refresh</button>{ingest && <button className="ad-btn primary" onClick={() => setShow(!show)}>{show ? <X size={15} /> : <Upload size={15} />} {show ? 'Hide uploads' : 'Upload images'}</button>}</Header>{ingest && <div hidden={!show}><Uploads refresh={refresh} /></div>}<SuppliedPhotos /><section className="ad-panel"><div className="ad-filters"><SearchBox value={q} onChange={setQ} placeholder="Search loaded images or folders" /><Field label="Workflow stage"><select value={filter} onChange={e => setFilter(e.target.value)}><option value="">All stages</option>{stages.map(s => <option key={s} value={s}>{pretty(s)}</option>)}</select></Field></div><div className="ad-panelhead"><h2>Uploaded images</h2><small>{result ? `${items.length} matching in loaded pages` : 'Loading'}</small></div><Alert text={err} />{!result ? <LoadState error={r.error} retry={refresh} /> : items.length ? <div className="ad-gallery">{items.map(a => <a key={a.id} href={'/admin/media/' + encodeURIComponent(a.id)}><div className="ad-thumb">{safeImage(a.previewUrl) ? <img loading="lazy" decoding="async" src={a.previewUrl} alt="" /> : <ImageIcon size={26} />}</div><div className="ad-cardbody"><Badge value={a.stage} /><strong>{a.alt || 'Media record'}</strong><small>{a.folder || 'No folder'} · v{a.rev}</small></div></a>)}</div> : <Empty title="No matching images" detail={result.nextCursor ? 'Load more or adjust the current filters.' : 'Uploads appear here after the server accepts them.'} />} {result?.nextCursor && <div className="ad-pad"><button className="ad-btn" disabled={more} onClick={loadMore}>{more ? 'Loading…' : 'Load more images'}</button></div>}</section></>;
}
function Uploads({
  refresh
}: {
  refresh: () => Promise<void>;
}) {
  const {
    session,
    api
  } = useDesk();
  const [queue, setQueue] = useState<UploadEntry[]>([]),
    [busy, setBusy] = useState(false),
    [warning, setWarning] = useState('');
  const xhr = useRef<XMLHttpRequest | null>(null),
    alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      xhr.current?.abort();
    };
  }, []);
  useDirty(queue.some(u => u.state !== 'done'));
  const update = (id: string, p: Partial<UploadEntry>) => setQueue(old => old.map(i => i.id === id ? {
    ...i,
    ...p
  } : i));
  function add(files: FileList | null) {
    if (!files) return;
    setWarning('');
    const selected = Array.from(files);
    if (queue.length + selected.length > 20) {
      setWarning('Keep each batch to 20 images or fewer. Remove finished items to make room.');
      return;
    }
    setQueue(old => [...old, ...selected.map(file => ({
      id: crypto.randomUUID(),
      file,
      alt: '',
      caption: '',
      folder: '',
      state: 'ready' as const,
      error: '',
      progress: 0
    }))]);
  }
  async function transmit(entry: UploadEntry) {
    const {
      file,
      alt,
      folder,
      caption,
      id
    } = entry;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > uploadLimitMiB * 1024 * 1024) throw Error(`Choose a JPEG, PNG or WebP image no larger than ${uploadLimitMiB} MiB.`);
    if (!alt.trim()) throw Error('Add descriptive alternative text before uploading.');
    const form = new FormData();
    for (const [k, v] of Object.entries({
      uploadId: id,
      alt,
      folder,
      caption
    })) form.append(k, v);
    form.append('file', file);
    return new Promise<{
      assetId: string;
      stage: string;
    }>((resolve, reject) => {
      const x = new XMLHttpRequest();
      xhr.current = x;
      x.open('POST', '/api/v1/admin/media/uploads');
      x.withCredentials = true;
      x.setRequestHeader('x-csrf-token', session.csrf);
      x.timeout = 120000;
      x.responseType = 'json';
      x.upload.onprogress = e => {
        if (e.lengthComputable && alive.current) update(id, {
          progress: Math.round(e.loaded / e.total * 100)
        });
      };
      x.onload = () => {
        if (x.status === 401) void api('/session').catch(() => {});
        if (x.status >= 200 && x.status < 300 && x.response?.assetId) {
          if (x.response.stage === 'failed') reject(Error('Media processing failed. Replace this file before trying again.'));else resolve(x.response);
        } else reject(Error(x.response?.message || 'The upload was not accepted.'));
      };
      x.onerror = x.ontimeout = x.onabort = () => reject(Error('The upload was interrupted. Retry this file to check its result.'));
      x.send(form);
    });
  }
  async function send(entries: UploadEntry[]) {
    if (busy) return;
    setBusy(true);
    for (const i of entries) {
      if (!alive.current) break;
      update(i.id, {
        state: 'sending',
        progress: 0,
        error: ''
      });
      try {
        const result = await transmit(i);
        if (alive.current) update(i.id, {
          state: 'done',
          progress: 100,
          result
        });
      } catch (e) {
        if (alive.current) update(i.id, {
          state: 'failed',
          error: msg(e)
        });
      }
    }
    if (alive.current) {
      setBusy(false);
      await refresh();
    }
  }
  return <section className="ad-panel ad-pad ad-stack"><div className="ad-kicker">PRIVATE INGEST</div><h2>Upload images</h2><Field label="Choose images" hint={`Single-frame JPEG, PNG or WebP · Maximum ${uploadLimitMiB} MiB each. Original files are not public.`}><input type="file" multiple accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={e => {
        add(e.target.files);
        e.target.value = '';
      }} /></Field><Alert text={warning} />{queue.map(i => <div className="ad-inset ad-stack" key={i.id}><div className="ad-sectionhead"><strong>{i.file.name}</strong><button className="ad-icon" aria-label={'Remove ' + i.file.name} disabled={busy} onClick={() => setQueue(q => q.filter(v => v.id !== i.id))}><X size={15} /></button></div>{i.state === 'done' ? <a className="ad-back" href={'/admin/media/' + i.result?.assetId}>Open asset · {pretty(i.result?.stage)}<ChevronRight size={15} /></a> : <><fieldset disabled={busy}><div className="ad-formgrid"><Field label="Alternative text"><input maxLength={240} value={i.alt} onChange={e => update(i.id, {
                alt: e.target.value
              })} /></Field><Field label="Folder (optional)"><input maxLength={80} value={i.folder} onChange={e => update(i.id, {
                folder: e.target.value
              })} /></Field><Field label="Caption (optional)" wide><input maxLength={600} value={i.caption} onChange={e => update(i.id, {
                caption: e.target.value
              })} /></Field></div></fieldset>{i.state === 'sending' && <label className="ad-field"><span>{i.progress === 100 ? 'Processing image…' : `Uploading: ${i.progress}%`}</span><progress value={i.progress} max={100} /></label>}<Alert text={i.error} />{i.state === 'failed' && <button className="ad-btn" disabled={busy} onClick={() => send([i])}>Retry this file</button>}</>}</div>)}{queue.some(i => i.state === 'ready') && <button className="ad-btn primary" disabled={busy} onClick={() => send(queue.filter(i => i.state === 'ready'))}><Upload size={15} /> Upload queued files</button>}</section>;
}
function Detail({
  id
}: {
  id: string;
}) {
  const r = useLoad<Asset>('/media/' + encodeURIComponent(id));
  return <><Back href="/admin/media">Media library</Back>{!r.data ? <LoadState error={r.error} retry={r.load} /> : <Review key={r.data.rev} asset={r.data} refresh={r.load} />}</>;
}
function Review({
  asset: a,
  refresh
}: {
  asset: Asset;
  refresh: () => Promise<void>;
}) {
  const {
      api,
      session: {
        staff
      }
    } = useDesk(),
    review = staff.role !== 'media',
    ingest = staff.role !== 'content',
    metadata = ['review', 'rejected'].includes(a.stage);
  const [alt, setAlt] = useState(a.alt),
    [caption, setCaption] = useState(a.caption),
    [folder, setFolder] = useState(a.folder),
    [rights, setRights] = useState('campus-owned'),
    [scope, setScope] = useState<string[]>([]),
    [end, setEnd] = useState(''),
    [ref, setRef] = useState(''),
    [checked, setChecked] = useState(false),
    [busy, setBusy] = useState(false),
    [err, setErr] = useState(''),
    [uses, setUses] = useState<Draft[] | null>(null);
  const dirty = alt !== a.alt || caption !== a.caption || folder !== a.folder;
  useDirty(dirty);
  const independent = a.owner !== staff.uid;
  async function act(action: string, data: Record<string, unknown> = {}, confirmation?: string) {
    if (busy || confirmation && !confirm(confirmation)) return;
    setBusy(true);
    setErr('');
    try {
      await api('/media/' + encodeURIComponent(a.id) + '/actions/' + action, 'POST', {
        expectedRev: a.rev,
        ...data
      });
      if (action === 'safe-delete') location.replace('/admin/media');else await refresh();
    } catch (e) {
      setErr(msg(e));
    } finally {
      setBusy(false);
    }
  }
  const reviewForm = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const mode = ((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement)?.value || 'approve';
    if (!scope.length || !checked) {
      setErr('Choose at least one usage scope and confirm your rights review.');
      return;
    }
    const info = {
      rights,
      scope,
      ...(end ? {
        rightsEnd: new Date(end).toISOString()
      } : {}),
      ...(rights !== 'campus-owned' ? {
        consentCaseId: ref.trim()
      } : {})
    };
    void act(mode, {
      ...info,
      ...(mode === 'record-consent' ? {
        verified: true
      } : {
        reviewed: true
      })
    }, mode === 'record-consent' ? 'Record these verified rights against this private case reference?' : 'Approve this asset only for the selected usage scopes?');
  };
  async function usage() {
    setErr('');
    try {
      const r = await api<{
        items: Draft[];
      }>('/content');
      const prefix = '/m/' + a.id + '/';
      setUses(r.items.filter(d => [d.image, ...(d.attachments || []), ...(d.images || []).map(i => i.src)].some(u => u?.startsWith(prefix))));
    } catch (e) {
      setErr(msg(e));
    }
  }
  return <><Header eyebrow="MEDIA LIBRARY / ASSET" title={a.alt || 'Media record'} description={'Revision ' + a.rev + ' · Updated ' + when(a.updatedAt)}><Badge value={a.stage} /></Header><Alert text={err} /><div className="ad-split"><section className="ad-panel ad-pad ad-stack"><h2>Private image preview</h2>{safeImage(a.previewUrl) ? <img className="ad-detail-image" src={a.previewUrl} alt={a.alt} /> : <Empty title="No preview available" detail="Only processed, non-withdrawn derivatives can be viewed." />}<dl className="ad-facts">{Object.entries({
            'Folder': a.folder || 'None',
            'Rights': pretty(a.rights),
            'Allowed use': a.scope?.map(pretty).join(', ') || 'Not approved',
            'Expiry': when(a.rightsEnd),
            'Uploaded by': a.owner,
            'Reviewer': a.reviewer || 'Not reviewed'
          }).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>{a.caption && <p>{a.caption}</p>}<button className="ad-btn" disabled={busy} onClick={usage}>Check draft usage</button>{uses && <div className="ad-note"><strong>References visible to your role</strong>{uses.length ? uses.map(d => <p key={d.id}>{d.title} · {pretty(d.kind)}</p>) : <p>No matching draft references.</p>}<small>The server separately checks live usage before deletion.</small></div>}</section><section className="ad-panel ad-pad ad-stack"><h2>Workflow</h2>{metadata && ingest && <form className="ad-stack" onSubmit={e => {
          e.preventDefault();
          void act('edit', {
            alt,
            caption,
            folder
          });
        }}><Field label="Alternative text"><input required maxLength={240} value={alt} onChange={e => setAlt(e.target.value)} /></Field><Field label="Caption"><textarea maxLength={600} rows={3} value={caption} onChange={e => setCaption(e.target.value)} /></Field><Field label="Folder"><input maxLength={80} value={folder} onChange={e => setFolder(e.target.value)} /></Field><button className="ad-btn" disabled={busy || !dirty}>Save description</button></form>}{a.stage === 'quarantine' && ingest && <button className="ad-btn" disabled={busy} onClick={() => act('retry-processing')}>Retry processing</button>}{a.stage === 'rejected' && ingest && <button className="ad-btn" disabled={busy || dirty} onClick={() => act('submit-review')}>Resubmit for review</button>}{a.stage === 'review' && a.owner === staff.uid && <div className="ad-note">The uploader cannot approve this image. A different authorized reviewer is required.</div>}{metadata && review && (independent || staff.role === 'super') && <form className="ad-stack ad-divider" onSubmit={reviewForm}><h3>Rights review</h3><Field label="Rights basis"><select value={rights} onChange={e => setRights(e.target.value)}>{['campus-owned', 'adult-approved', 'guardian-verified'].map(s => <option key={s} value={s}>{pretty(s)}</option>)}</select></Field><div className="ad-field"><span>Permitted surfaces</span><div className="ad-checkgrid">{scopes.map(v => <label key={v}><input type="checkbox" checked={scope.includes(v)} onChange={e => setScope(e.target.checked ? [...scope, v] : scope.filter(s => s !== v))} />{pretty(v)}</label>)}</div></div><Field label={'Rights expiry (' + Intl.DateTimeFormat().resolvedOptions().timeZone + ')'}><input required={rights !== 'campus-owned'} type="datetime-local" value={end} onChange={e => setEnd(e.target.value)} /></Field>{rights !== 'campus-owned' && <Field label="Verified private consent case" hint="Use only the case reference; keep family evidence offline."><input required pattern="case_[a-zA-Z0-9_\-]{6,64}" placeholder="case_…" value={ref} onChange={e => setRef(e.target.value)} /></Field>}<label className="ad-inlinecheck"><input required type="checkbox" checked={checked} onChange={e => setChecked(e.target.checked)} />I verified the image, rights basis, scope and expiry.</label><div className="ad-actions">{a.stage === 'review' && independent && <button className="ad-btn primary" value="approve" disabled={busy || dirty}>Approve asset</button>}{rights !== 'campus-owned' && staff.role === 'super' && <button className="ad-btn" value="record-consent" disabled={busy || dirty}>Record verified consent</button>}</div></form>}{a.stage === 'review' && review && <button className="ad-btn" disabled={busy || dirty} onClick={() => act('reject', {}, 'Return this image to the curator without approving it?')}>Reject image</button>}<div className="ad-divider ad-stack"><h3>Remove access</h3><p>Withdrawal stops delivery and removes derivatives. Safe deletion also checks whether a live release still references the asset.</p><div className="ad-actions">{a.stage !== 'withdrawn' && <button className="ad-btn danger" disabled={busy || dirty} onClick={() => act('withdraw', {}, 'Withdraw this image and remove its derivatives now?')}>Withdraw now</button>}{ingest && <button className="ad-btn danger" disabled={busy || dirty} onClick={() => act('safe-delete', {}, 'Permanently delete this asset if it is safe to do so?')}>Safe delete</button>}</div></div></section></div></>;
}
