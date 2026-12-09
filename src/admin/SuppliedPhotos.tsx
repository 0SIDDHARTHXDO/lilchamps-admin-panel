import { memo, useEffect, useState } from 'react';
import { Alert, ApiError, msg, useDesk } from './common';
import { serverPasswordAuth } from './Auth';

type Photo = {
  slug: string; title: string; alt: string; width: number; height: number;
  enabled: boolean; url: string; previewUrl: string | null;
};
type Collection = { localOnly: boolean; rev: number; items: Photo[] };
const base = '/school-collection';

export const SuppliedPhotos = memo(function SuppliedPhotos({ onSelect }: { onSelect?: (url: string) => void }) {
  const { api } = useDesk();
  const [data, setData] = useState<Collection | null>(null);
  const [error, setError] = useState(''), [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false), [reload, setReload] = useState(0);
  useEffect(() => {
    let active = true;
    // Only a UI optimisation; the API enforces the actual preview/role boundaries.
    if (!serverPasswordAuth && !['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) return;
    api<Collection>(base).then(result => { if (active) setData(result); }).catch(e => {
      if (!active) return;
      setData(null);
      if (!(e instanceof ApiError && e.status === 404)) setError(msg(e));
    });
    return () => { active = false; };
  }, [api, reload]);

  async function toggle(p: Photo) {
    if (!data || busy) return;
    const question = p.enabled ? 'Withdraw this photo from the website?' : 'Enable this photo again? Existing published placements will show it again.';
    if (!window.confirm(question)) return;
    setBusy(true); setNotice(''); setError('');
    try {
      setData(await api<Collection>(base, 'PATCH', { slug: p.slug, enabled: !p.enabled, expectedRev: data.rev }));
      setNotice(`${p.title} ${p.enabled ? 'withdrawn from' : 'enabled for'} the ${data.localOnly ? 'local preview' : 'website'}.`);
    } catch (e) {
      setError(msg(e));
      if (e instanceof ApiError && e.status === 409) setReload(n => n + 1);
    } finally { setBusy(false); }
  }
  const refresh = () => { setError(''); setNotice(''); setReload(n => n + 1); };
  if (!data && !error) return null;
  const photos = (data?.items || []).filter(p => !onSelect || p.enabled);
  return <section className={onSelect ? 'ad-stack' : 'ad-panel'} aria-label="Supplied school photos">
    <div className="ad-panelhead"><div><small>{data?.localOnly ? 'LOCAL PREVIEW ONLY' : 'SCHOOL COLLECTION'}</small><h2>Supplied school photos</h2></div>
      {!onSelect && <button type="button" className="ad-btn" disabled={busy} onClick={refresh}>Refresh collection</button>}
    </div>
    <div className="ad-pad ad-stack"><p>{data?.localOnly ? 'These photographs are for preview on this computer. They are not cleared for a public website and do not establish guardian consent.' : 'School-supplied photographs. Confirm school and guardian publication permission before using them in public placements.'}</p>
      <Alert text={error} /><Alert text={notice} success />
      {onSelect && error && <button type="button" className="ad-btn" onClick={refresh}>Retry collection</button>}
      {data && !photos.length && <small>No supplied photos are currently available.</small>}
    </div>
    <div className="ad-gallery">{photos.map(p => <article key={p.slug} className="ad-inset">
      {p.previewUrl && <div className="ad-thumb"><img loading="lazy" decoding="async" width={p.width} height={p.height} src={p.previewUrl} alt={p.alt} /></div>}
      <div className="ad-cardbody"><strong>{p.title}</strong><small>{p.width} × {p.height} · {p.enabled ? 'Use enabled' : 'Withdrawn'}</small>
        {onSelect ? <button className="ad-btn" type="button" aria-label={'Choose ' + p.title} onClick={() => onSelect(p.url)}>Choose photo</button> :
          <button className="ad-btn" type="button" aria-label={(p.enabled ? 'Withdraw ' : 'Re-enable ') + p.title} disabled={busy} onClick={() => toggle(p)}>{p.enabled ? 'Withdraw photo' : 'Re-enable photo'}</button>}
      </div>
    </article>)}</div>
  </section>;
});
