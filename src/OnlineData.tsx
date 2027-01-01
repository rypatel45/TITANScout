import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import { none, refresh, type External } from './online';
import events from './config/events.json';

/** Pop-up for The Blue Alliance and Statbotics downloads (lead only). */
export default function OnlineData({ event }: { event: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [msg, setMsg] = useState('');
  const drafts = useLiveQuery(async () => Object.fromEntries(
    (await db.drafts.bulkGet([`external:${event}`, `eventCode:${event}`, 'tbaKey'])).flatMap(d => d ? [[d.key, d.value]] : [])), [event]);
  if (!drafts) return null;

  const ext: External = drafts[`external:${event}`] ? JSON.parse(drafts[`external:${event}`]) : none;
  const code: string = drafts[`eventCode:${event}`] ?? events.find(e => e.name === event)?.tbaCode ?? '';
  const key: string = drafts.tbaKey ?? '';
  const save = (k: string, value: string) => db.drafts.put({ key: k, value });

  return <>
    <button className="btn-quiet w-full" onClick={() => dialog.current?.showModal()}>Online data…</button>
    <dialog ref={dialog} aria-label="Online data" className="card m-auto w-[min(28rem,92vw)] text-ink backdrop:bg-black/70">
      <div className="space-y-3">
        <h2 className="text-xl font-bold">Online data</h2>
        <p className="text-sm text-muted">{event}. {ext.at ? `Updated ${new Date(ext.at).toLocaleString()}` : 'Not downloaded yet'}</p>
        <label className="block">Event code<input className="field mt-1" placeholder="e.g. 2026onsca1" defaultValue={code} onChange={e => save(`eventCode:${event}`, e.target.value.trim().toLowerCase())} /></label>
        <label className="block">Blue Alliance key<input className="field mt-1" type="password" defaultValue={key} onChange={e => save('tbaKey', e.target.value.trim())} /></label>
        <p role="status">{msg}</p>
        <div className="flex gap-2">
          <button className="btn flex-1 disabled:opacity-40" disabled={!code || msg === 'Loading…'}
            onClick={() => { setMsg('Loading…'); refresh(`external:${event}`, code, key, ext).then(setMsg, () => setMsg('⚠ Could not save.')); }}>Update</button>
          <button className="btn-quiet" onClick={() => dialog.current?.close()}>Close</button>
        </div>
      </div>
    </dialog>
  </>;
}
