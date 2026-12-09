import { useEffect, useId, useState } from 'react';
import { ChevronRight, Image as ImageIcon } from 'lucide-react';
import { Alert, msg, pretty, safeImage, useDesk } from './common';
import { SuppliedPhotos } from './SuppliedPhotos';
export type Asset = {
  id: string;
  assetId: string;
  stage: string;
  rev: number;
  alt: string;
  caption: string;
  folder: string;
  rights: string;
  scope: string[];
  rightsEnd?: string;
  reviewer?: string;
  owner: string;
  createdAt: string;
  updatedAt: string;
  previewUrl?: string;
  url: string;
};
export function privateImage(url?: string) {
  if (!safeImage(url)) return undefined;
  const school = url!.match(/^\/school-photos\/([a-z0-9]+(?:-[a-z0-9]+)*)\/display\.webp$/);
  if (school) return `/api/v1/admin/school-collection/${school[1]}/preview`;
  const parts = url!.match(/^\/m\/(m_[a-f0-9]{32})\/[\w.-]+$/);
  return parts ? `/api/v1/admin/media/${parts[1]}/preview` : url!.startsWith('/art/') ? url : undefined;
}
export function AssetField({
  label,
  scope,
  value,
  onChange
}: {
  label: string;
  scope: string;
  value: string;
  onChange: (s: string) => void;
}) {
  const {
      api
    } = useDesk(),
    id = useId();
  const [open, setOpen] = useState(false),
    [items, setItems] = useState<Asset[]>([]),
    [cursor, setCursor] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  async function load(next = '') {
    setBusy(true);
    setError('');
    try {
      const r = await api<{
        items: Asset[];
        nextCursor?: string;
      }>('/media?limit=50' + (next ? '&cursor=' + encodeURIComponent(next) : ''));
      const fresh = r.items.filter(a => a.stage === 'approved' && a.scope.includes(scope) && (!a.rightsEnd || Date.parse(a.rightsEnd) > Date.now()));
      setItems(v => next ? [...v, ...fresh] : fresh);
      setCursor(r.nextCursor || '');
    } catch (e) {
      setError(msg(e));
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (open) void load();
  }, [open, scope]);
  function select(url: string) {
    onChange(url);
    setOpen(false);
  }
  return <div className="ad-field wide"><span>{label}</span>
    <div className="ad-assetchoice">{privateImage(value) && <img loading="lazy" decoding="async" width="80" height="64" src={privateImage(value)} alt="" />}<div className="grow"><small>{value || 'No image selected'}</small><div className="ad-actions">
      <button type="button" className="ad-btn" aria-controls={id} aria-expanded={open} onClick={() => setOpen(!open)}><ImageIcon size={14} />{open ? 'Close library' : 'Choose image'}</button>
      {value && <button type="button" className="ad-btn" onClick={() => onChange('')}>Remove</button>}
    </div></div></div>
    {open && <div id={id} className="ad-inset ad-stack">
      <SuppliedPhotos onSelect={select} />
      <strong>Approved uploads</strong><small>Approved for {pretty(scope).toLowerCase()} use</small><Alert text={error} />
      {items.map(i => <button className="ad-row" key={i.id} type="button" onClick={() => select(i.url)}><span>{i.alt || i.id}</span><ChevronRight size={15} /></button>)}
      {!items.length && !busy && !error && <small>No eligible uploads on the loaded pages.</small>}
      {busy ? <small>Loading uploads…</small> : error ? <button className="ad-btn" type="button" onClick={() => load(cursor)}>Retry</button> : cursor && <button type="button" className="ad-btn" onClick={() => load(cursor)}>Load more</button>}
    </div>}
  </div>;
}
