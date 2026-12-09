import { useState, type FormEvent } from 'react';
import { Save, Settings2 } from 'lucide-react';
import type { Settings } from '../shared/model';
import { routes } from '../shared/routes';
import { Alert, ApiError, Field, Header, LoadState, msg, pretty, useDesk, useDirty, useLoad } from './common';
import { AssetField, privateImage } from './AssetField';
type Response = {
  settings: Settings;
  rev: number;
};
const locked = ['/', '/privacy', '/contact', '/admissions'];
const tabs = {
  school: 'School & office',
  appearance: 'Appearance',
  navigation: 'Navigation',
  privacy: 'Intake policy'
};
function ratio(hex: string) {
  const l = hex.slice(1).match(/.{2}/g)?.map(v => parseInt(v, 16) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
  return l && l.length === 3 ? 1.05 / (.05 + .2126 * l[0] + .7152 * l[1] + .0722 * l[2]) : 0;
}
export default function SettingsDesk({
  section
}: {
  section?: string;
}) {
  const r = useLoad<Response>('/settings');
  return !r.data ? <><Header eyebrow="ADMINISTRATION" title="Site settings" /><LoadState error={r.error} retry={r.load} /></> : <SettingsForm initial={r.data} section={section} />;
}
function SettingsForm({
  initial,
  section
}: {
  initial: Response;
  section?: string;
}) {
  const {
      api,
      session
    } = useDesk(),
    superuser = session.staff.role === 'super';
  const [saved, setSaved] = useState(initial),
    [s, setS] = useState(initial.settings),
    [classes, setClasses] = useState(s.classes.join('\n')),
    [tab, setTab] = useState(section && Object.hasOwn(tabs, section) && (section !== 'privacy' || superuser) ? section : 'school'),
    [busy, setBusy] = useState(false),
    [err, setErr] = useState(''),
    [ok, setOk] = useState(''),
    [conflict, setConflict] = useState(false);
  const change = <K extends keyof Settings,>(k: K, v: Settings[K]) => {
    setS(prev => ({
      ...prev,
      [k]: v
    }));
    setOk('');
  };
  const next = {
    ...s,
    classes: classes.split('\n').map(v => v.trim()).filter(Boolean)
  };
  const diffs = Object.fromEntries((Object.keys(next) as (keyof Settings)[]).filter(k => JSON.stringify(next[k]) !== JSON.stringify(saved.settings[k])).map(k => [k, next[k]]));
  const dirty = Object.keys(diffs).length > 0;
  useDirty(dirty);
  async function save(e: FormEvent) {
    e.preventDefault();
    if (busy || !dirty || !confirm('Apply these settings to the public school website now?')) return;
    setBusy(true);
    setErr('');
    setOk('');
    try {
      if ('primaryColor' in diffs && ratio(s.primaryColor) < 4.5) throw Error('Choose a darker primary color with at least 4.5:1 contrast against white.');
      if (new Set(next.classes).size !== next.classes.length) throw Error('Class labels must be unique.');
      const result = await api<Response>('/settings', 'PATCH', {
        expectedRev: saved.rev,
        ...diffs
      });
      setSaved(result);
      setS(result.settings);
      setClasses(result.settings.classes.join('\n'));
      setOk('The public site settings have been updated.');
    } catch (e) {
      setErr(msg(e));
      if (e instanceof ApiError && e.status === 409) setConflict(true);
    } finally {
      setBusy(false);
    }
  }
  const text = (k: 'name' | 'shortName' | 'strapline' | 'phone' | 'email' | 'address' | 'hours' | 'footerText' | 'heroTitle' | 'heroAccent' | 'heroText' | 'heroEyebrow' | 'privacyVersion', label: string, max: number, area = false) => <Field label={label} wide={area}>{area ? <textarea rows={3} value={s[k] || ''} maxLength={max} onChange={e => change(k, e.target.value)} /> : <input type={k === 'email' ? 'email' : 'text'} required={['name', 'shortName', 'privacyVersion'].includes(k)} maxLength={max} value={s[k] || ''} onChange={e => change(k, e.target.value)} />}</Field>;
  return <><Header eyebrow="ADMINISTRATION / WEBSITE" title="Site settings" description="Manage the public identity, office information and navigation of your school website." /><Alert text={err} /><Alert success text={ok} />{conflict && <button className="ad-btn" onClick={() => {
      if (confirm('Discard unsaved settings and load the latest revision?')) location.reload();
    }}>Reload latest settings</button>}<div className="ad-tabs">{Object.entries(tabs).filter(([k]) => superuser || k !== 'privacy').map(([k, label]) => <button key={k} aria-pressed={tab === k} onClick={() => setTab(k)}>{label}</button>)}</div><form className="ad-panel ad-pad ad-stack" onSubmit={save}><div className="ad-sectionhead"><h2>{tabs[tab as keyof typeof tabs]}</h2><small>Revision {saved.rev} · {dirty ? 'Unsaved changes' : 'Up to date'}</small></div><fieldset disabled={busy}><div className="ad-formgrid">{tab === 'school' ? <>{text('name', 'School name', 150)}{text('shortName', 'Short name', 70)}{text('strapline', 'School strapline', 160)}{text('email', 'Public office email', 254)}{text('phone', 'Public office phone', 60)}{text('hours', 'Office hours', 300)}{text('address', 'Office address', 500, true)}<Field label="Admissions intake"><select value={s.admissionState} onChange={e => change('admissionState', e.target.value as Settings['admissionState'])}>{['open', 'closed', 'coming-soon'].map(v => <option key={v} value={v}>{pretty(v)}</option>)}</select></Field>{text('footerText', 'Footer text', 1000, true)}</> : tab === 'appearance' ? <>{text('heroEyebrow', 'Hero eyebrow', 150)}{text('heroTitle', 'Hero heading', 200)}{text('heroAccent', 'Hero accent text', 200)}{text('heroText', 'Hero description', 1000, true)}<AssetField label="Hero image" value={s.heroImage} scope="hero" onChange={v => change('heroImage', v)} />{superuser && <><Field label="Primary color" hint={'Contrast with white: ' + ratio(s.primaryColor).toFixed(2) + ':1'}><input type="color" value={s.primaryColor} onChange={e => change('primaryColor', e.target.value)} /></Field><AssetField label="School logo" scope="logo" value={s.logo || ''} onChange={v => change('logo', v)} /></>}<div className="ad-field wide"><span>Identity preview</span><div className="ad-brandpreview" style={{
                backgroundColor: s.primaryColor
              }}>{privateImage(s.logo) && <img src={privateImage(s.logo)} alt="" />}<strong>{s.shortName}</strong><small>{s.strapline}</small></div></div></> : tab === 'navigation' ? <div className="ad-field wide"><p>Choose pages available on the public website. Essential routes remain enabled. Published links must be updated before disabling their destination.</p><div className="ad-checkgrid">{Object.entries(routes).map(([path, name]) => <label key={path}><input type="checkbox" disabled={locked.includes(path)} checked={locked.includes(path) || s.enabledPages.includes(path)} onChange={e => change('enabledPages', e.target.checked ? [...s.enabledPages, path] : s.enabledPages.filter(v => v !== path))} />{name}{locked.includes(path) ? ' (required)' : ''}</label>)}</div></div> : superuser ? <>{text('privacyVersion', 'Published privacy notice version', 100)}<Field label="Admission classes" wide hint="One unique class per line. These are the choices families can submit."><textarea rows={7} value={classes} onChange={e => setClasses(e.target.value)} /></Field></> : null}</div></fieldset><div className="ad-note"><Settings2 size={16} /> Applying changes updates the public settings immediately. Publication actions are recorded in the audit log.</div><div className="ad-actions"><button className="ad-btn primary" disabled={!dirty || busy || conflict}><Save size={15} />{busy ? 'Applying…' : 'Apply site settings'}</button>{dirty && <button type="button" className="ad-btn" onClick={() => {
          setS(saved.settings);
          setClasses(saved.settings.classes.join('\n'));
          setErr('');
        }}>Discard edits</button>}</div></form></>;
}
