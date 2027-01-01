import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import { db, type Settings } from './db';

export interface TbaEvent { name: string; code: string; date: string; }
const TEAM = 'frc5719';
const PREFIX = 'TSE2|'; // TSE2|part|total|text

/** Lead: load our events and share one by QR. Scouts: scan it. The API key is never in the QR. */
export default function EventSetup({ s, onPick }: { s: Settings; onPick: (event: string, code: string) => void }) {
  const [msg, setMsg] = useState('');
  const [frames, setFrames] = useState<string[]>([]);
  const [i, setI] = useState(0);
  const [image, setImage] = useState('');
  const [scanning, setScanning] = useState(false);
  const [found, setFound] = useState<{ name: string; code: string; teams?: number[]; schedule?: unknown[] }>();
  const video = useRef<HTMLVideoElement>(null);
  const code = useLiveQuery(async () => (await db.drafts.get(`eventCode:${s.event}`))?.value ?? '', [s.event]) ?? '';

  useEffect(() => setFrames([]), [s.event]);
  useEffect(() => {
    if (!frames.length) return setImage('');
    QRCode.toDataURL(frames[i % frames.length], { width: 480, margin: 4 }).then(setImage, () => setMsg('⚠ Could not make the QR code.'));
    const t = setTimeout(() => setI(i + 1), 800);
    return () => clearTimeout(t);
  }, [frames, i]); // an old QR would share the wrong event

  const load = async () => {
    setMsg('Loading…');
    try {
      const key = (await db.drafts.get('tbaKey'))?.value;
      if (!key) return setMsg('⚠ Add your Blue Alliance key under Online data first.');
      const now = new Date(), year = now.getFullYear();
      // Late in the year also look ahead; early on, also look back.
      const years = [year, now.getMonth() >= 9 ? year + 1 : year - 1];
      const results = await Promise.allSettled(years.map(async y => {
        const res = await fetch(`https://www.thebluealliance.com/api/v3/team/${TEAM}/events/${y}/simple`, { headers: { 'X-TBA-Auth-Key': key } });
        if (!res.ok) throw new Error(String(res.status));
        return res.json();
      }));
      const list: TbaEvent[] = results.flatMap(r => r.status === 'fulfilled' ? r.value : [])
        .map((e: any) => ({ name: `${e.name} (${e.year})`, code: e.key, date: e.start_date }))
        .sort((a, b) => b.date.localeCompare(a.date));
      if (!list.length) return setMsg('⚠ No events loaded. Check the key and your internet.');
      await db.drafts.put({ key: 'tbaEvents', value: JSON.stringify(list) });
      setMsg(`✓ ${list.length} events added to the Event list.`);
    } catch { setMsg('⚠ Could not load events.'); }
  };

  useEffect(() => {
    if (!scanning) return;
    let stopped = false, timer = 0, stream: MediaStream | undefined;
    const canvas = document.createElement('canvas');
    const parts: string[] = [];
    const scan = () => {
      const v = video.current, ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (v?.videoWidth && ctx) {
        canvas.width = v.videoWidth; canvas.height = v.videoHeight;
        ctx.drawImage(v, 0, 0);
        const text = jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height)?.data;
        const m = text?.match(/^TSE2\|(\d+)\|(\d+)\|([\s\S]*)$/);
        if (m) {
          parts[Number(m[1])] = m[3];
          const got = parts.slice(0, Number(m[2]));
          setMsg(`Reading ${Object.keys(got).length} of ${m[2]}…`);
          if (Object.keys(got).length === Number(m[2])) {
            try {
              const event = JSON.parse(got.join(''));
              if (event.name && typeof event.code === 'string') { setMsg(''); setFound(event); return setScanning(false); }
            } catch { parts.length = 0; /* mixed codes: start again */ }
          }
        }
      }
      if (!stopped) timer = window.setTimeout(scan, 150);
    };
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }).then(async media => {
      if (stopped) return media.getTracks().forEach(t => t.stop());
      stream = media;
      video.current!.srcObject = media;
      await video.current!.play();
      scan();
    }).catch(() => { setMsg('⚠ Camera unavailable.'); setScanning(false); });
    return () => { stopped = true; clearTimeout(timer); stream?.getTracks().forEach(t => t.stop()); };
  }, [scanning]);

  const share = async () => {
    const saved = (await db.drafts.get(`external:${s.event}`))?.value;
    const ext = saved ? JSON.parse(saved) : {};
    const same = ext.code === code;
    const text = JSON.stringify({ name: s.event, code, teams: same ? Object.keys(ext.names).map(Number) : [], schedule: same ? ext.schedule : undefined });
    const total = Math.ceil(text.length / 500);
    setI(0);
    setFrames(Array.from({ length: total }, (_, n) => `${PREFIX}${n}|${total}|${text.slice(n * 500, (n + 1) * 500)}`));
  };

  /** Adds the shared teams and schedule without dropping anything already on this phone. */
  const accept = async (e: NonNullable<typeof found>) => {
    const key = `external:${e.name}`;
    const saved = (await db.drafts.get(key))?.value;
    const old = saved && JSON.parse(saved).code === e.code ? JSON.parse(saved) : { names: {}, epa: {} };
    const names = { ...Object.fromEntries((e.teams ?? []).map(t => [t, ''])), ...old.names };
    await db.drafts.put({ key, value: JSON.stringify({ ...old, code: e.code, names, schedule: e.schedule ?? old.schedule }) });
    onPick(e.name, e.code);
    setMsg(`✓ Event set to ${e.name}`);
    setFound(undefined);
  };

  return <div className="space-y-2">
    <div className="flex flex-wrap gap-2">
      {s.role === 'lead' && <button className="btn-quiet flex-1" onClick={load}>Load our events</button>}
      {s.role === 'lead' && <button className="btn-quiet flex-1" disabled={!s.event} onClick={() => frames.length ? setFrames([]) : share()}>{image ? 'Hide event QR' : 'Show event QR'}</button>}
      <button className="btn-quiet flex-1" onClick={() => { setFound(undefined); setScanning(!scanning); }}>{scanning ? 'Stop camera' : 'Scan event QR'}</button>
    </div>
    {image && <img src={image} alt={`QR code for ${s.event}`} className="w-full max-w-xs mx-auto rounded-md" />}
    {scanning && <video ref={video} muted playsInline className="w-full rounded-md" />}
    {found && <button className="btn w-full" onClick={() => accept(found)}>Switch to {found.name}</button>}
    <p role="status" className="text-sm">{msg}</p>
  </div>;
}
