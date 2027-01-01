import { lazy, Suspense, useEffect, useState } from 'react';
import type { TbaEvent } from './EventSetup';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Settings } from './db';
import { PAGES, STAGES, type Page } from './pages';
import { Icon, Logo } from './icons';
import OnlineData from './OnlineData';
import events from './config/events.json';
import scouts from './config/scouts.json';

const EventSetup = lazy(() => import('./EventSetup')); // loads the QR libraries only here

/** A value typed before dropdowns existed stays selectable, so its records aren't hidden. */
function Pick({ label, value, options, onChange }: { label: string; value: string; options: string[]; onChange: (v: string) => void }) {
  return <label className="block">{label}
    <select className="field mt-1" value={value} onChange={e => onChange(e.target.value)}>
      <option value="" disabled>Choose…</option>
      {value && !options.includes(value) && <option value={value}>{value} (not in list)</option>}
      {options.map(o => <option key={o}>{o}</option>)}
    </select>
  </label>;
}

/** A grouped list of links. */
export function Menu({ pages }: { pages: Page[] }) {
  return <div className="card !p-0 divide-y divide-line overflow-hidden">{pages.map(p =>
    <a key={p.id} href={`#/${p.id}`} className="flex items-center gap-3 p-4 min-h-16 hover:bg-pink/10">
      <span className="text-pink"><Icon id={p.id} /></span>
      <span className="flex-1"><b className="block">{p.label}</b></span>
      <span aria-hidden="true" className="text-muted">›</span>
    </a>)}</div>;
}

export function Home({ s }: { s: Settings }) {
  const records = useLiveQuery(() => db.records.toArray(), []) ?? [];
  const live = records.filter(r => !r.deletedAt && r.event === s.event);
  const of = (type: string) => live.filter(r => r.type === type);
  const ready = s.scout && s.event;
  const totals: [string, number][] = [
    ['Matches scouted', of('match').length], ['Pit reports', of('pit').length],
    ['Teams seen', new Set([...of('match'), ...of('pit')].map(r => r.team)).size],
    ['Open talk flags', of('talk').filter(r => !r.data.done).length],
  ];
  return <>
    <header className="card !p-0 overflow-hidden">
      <div className="flex flex-col sm:flex-row sm:items-center gap-5 p-6 md:p-8">
        <Logo className="w-24 h-24 md:w-32 md:h-32" />
        <div className="flex-1">
          <h1 className="text-4xl md:text-6xl font-bold leading-none">TITANScout</h1>
          <p className="mt-2 text-muted">Scouting by FRC Team 5719, the Pink Titans</p>
          <p className="mt-1">{ready ? <><b>{s.event}</b> <span className="text-muted">scouted by {s.scout}</span></> : 'Add your name and event to begin.'}</p>
        </div>
        <div className="flex flex-col gap-2">
          <a className="btn flex items-center justify-center min-h-12" href={ready ? '#/match' : '#/settings'}>{ready ? 'Scout a match' : 'Set up'}</a>
          {ready && <a className="btn-quiet flex items-center justify-center min-h-12" href="#/pit">Scout a pit</a>}
        </div>
      </div>
    </header>
    <dl className="grid grid-cols-2 md:grid-cols-4 gap-px bg-line border border-line rounded-2xl overflow-hidden">
      {totals.map(([label, n]) => <div key={label} className="bg-bg p-5"><dd className="text-4xl font-bold">{n}</dd><dt className="text-sm text-muted">{label}</dt></div>)}
    </dl>
    <div className="grid gap-6 xl:grid-cols-3">{STAGES.map((stage, i) => <section key={stage} className="space-y-3">
      <h2 className="heading flex items-center gap-2"><span className="grid place-items-center w-7 h-7 rounded-full border border-pink text-pink text-sm">{i + 1}</span>{stage}</h2>
      <Menu pages={PAGES.filter(p => p.stage === i + 1)} />
    </section>)}</div>
  </>;
}

export function SettingsScreen({ s }: { s: Settings }) {
  const [form, setForm] = useState(s);
  const used = useLiveQuery(async () => (await db.records.toArray()).filter(r => r.type !== 'test').map(r => r.event), []) ?? [];
  const [name, setName] = useState('');
  const added: string[] = JSON.parse(useLiveQuery(() => db.drafts.get('scoutNames'), [])?.value ?? '[]');
  const names = [...new Set([...scouts, ...added])];
  const addName = () => {
    const typed = name.trim().replace(/\s+/g, ' ');
    if (!typed) return;
    // Ignore capitals, so one person can't end up with two names.
    const existing = names.find(n => n.toLowerCase() === typed.toLowerCase());
    if (!existing) db.drafts.put({ key: 'scoutNames', value: JSON.stringify([...added, typed]) });
    change({ scout: existing ?? typed });
    setName('');
  };
  const tba: TbaEvent[] = JSON.parse(useLiveQuery(() => db.drafts.get('tbaEvents'), [])?.value ?? '[]');
  const pickEvent = async (event: string, code?: string) => {
    // Save the code first, so online data opens with it filled in.
    const found = code ?? tba.find(e => e.name === event)?.code;
    if (found) await db.drafts.put({ key: `eventCode:${event}`, value: found });
    change({ event });
  };
  const [persisted, setPersisted] = useState<boolean>();
  useEffect(() => { navigator.storage?.persisted?.().then(setPersisted); }, []);
  const change = (patch: Partial<Settings>) => {
    setForm(f => ({ ...f, ...patch }));
    db.settings.update('me', patch);
  };
  return <div className="card space-y-4 max-w-xl">
    <Pick label="Scout name" value={form.scout} options={names} onChange={scout => change({ scout })} />
    <div className="flex gap-2">
      <input className="field" placeholder="New name" aria-label="New scout name" value={name} onChange={e => setName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') addName(); }} />
      <button className="btn-quiet" disabled={!name.trim()} onClick={addName}>Add</button>
    </div>
    {s.role === 'lead' ? <Pick label="Event" value={form.event} options={[...new Set([...tba.map(e => e.name), ...events.map(e => e.name), ...used])]} onChange={event => pickEvent(event)} />
      : <p>Event: <b>{s.event || 'none yet. Scan the lead’s event QR.'}</b></p>}
    <Suspense fallback={null}><EventSetup s={{ ...form, role: s.role }} onPick={pickEvent} /></Suspense>
    <p>Signed in as <b>{s.role}</b></p>
    <button className="btn-quiet" onClick={() => db.drafts.delete('auth')}>Sign out</button>
    {s.role === 'lead' && form.event && <OnlineData key={form.event} event={form.event} />}
    <p>Protected storage: {persisted ? '✓ granted' : '✗ not granted'}</p>
    <button className="btn" onClick={() => navigator.storage?.persist?.().then(setPersisted)}>Request protected storage</button>
    <p className="text-sm text-muted break-all">Device ID: {s.deviceId}</p>
  </div>;
}
