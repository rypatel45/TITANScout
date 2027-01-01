import { matchName } from './online';
import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import { db, type ScoutRecord } from './db';
import { download, exportable, importRecords, toCsv, toFrames, unsent, restore } from './transferData';

function Send() {
  const waiting = useLiveQuery(unsent, []);
  const [batch, setBatch] = useState<{ records: ScoutRecord[]; frames: string[] }>();
  const [i, setI] = useState(0);
  const [play, setPlay] = useState(true);
  const [image, setImage] = useState('');
  const frame = batch?.frames[i];

  useEffect(() => { if (frame) QRCode.toDataURL(frame, { width: 640, margin: 4 }).then(setImage); }, [frame]);
  useEffect(() => {
    if (!batch || !play) return;
    const t = setInterval(() => setI(n => (n + 1) % batch.frames.length), 800);
    return () => clearInterval(t);
  }, [batch, play]);

  if (!batch) return <div className="card space-y-3">
    <h2 className="heading">Send by QR</h2>
    <p><b className="text-4xl">{waiting?.length ?? 0}</b> unsent records</p>
    <button className="btn w-full disabled:opacity-40" disabled={!waiting?.length}
      onClick={() => { setI(0); setBatch({ records: waiting!, frames: toFrames(waiting!) }); }}>Show QR</button>
  </div>;

  const confirm = async () => {
    await db.sent.bulkPut(batch.records.map(r => ({ id: r.id, revision: r.revision })));
    setBatch(undefined);
  };
  return <div className="card space-y-3 text-center">
    <p>Code {i + 1} of {batch.frames.length}, {batch.records.length} records</p>
    <img src={image} alt={`QR code ${i + 1}`} className="w-full max-w-sm mx-auto rounded-xl" />
    <div className="flex gap-2">
      <button className="btn-quiet flex-1" onClick={() => { setPlay(false); setI((i + batch.frames.length - 1) % batch.frames.length); }}>Back</button>
      <button className="btn-quiet flex-1" onClick={() => setPlay(!play)}>{play ? 'Pause' : 'Play'}</button>
      <button className="btn-quiet flex-1" onClick={() => { setPlay(false); setI((i + 1) % batch.frames.length); }}>Next</button>
    </div>
    <button className="btn w-full" onClick={confirm}>Laptop got all {batch.records.length}: mark sent</button>
    <button className="btn-quiet w-full" onClick={() => setBatch(undefined)}>Cancel</button>
  </div>;
}

function Scanner() {
  const video = useRef<HTMLVideoElement>(null);
  const [status, setStatus] = useState('Starting camera…');
  useEffect(() => {
    let stopped = false, timer = 0, stream: MediaStream | undefined;
    const batches = new Map<string, Map<number, string>>();
    const done = new Set<string>();
    const canvas = document.createElement('canvas');
    const scan = async () => {
      const v = video.current, ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (v?.videoWidth && ctx) {
        canvas.width = v.videoWidth; canvas.height = v.videoHeight;
        ctx.drawImage(v, 0, 0);
        const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const found = jsQR(image.data, image.width, image.height)?.data;
        const m = found?.match(/^TS1\|([^|]+)\|(\d+)\|(\d+)\|([\s\S]*)$/);
        if (m && !done.has(m[1])) {
          const [, id, part, total, text] = m;
          const parts = batches.get(id) ?? new Map<number, string>();
          batches.set(id, parts.set(Number(part), text));
          const all = Array.from({ length: Number(total) }, (_, n) => n + 1);
          const missing = all.filter(n => !parts.has(n));
          if (missing.length) setStatus(`Got ${parts.size} of ${total}. Missing codes: ${missing.join(', ')}`);
          else {
            try {
              const records = JSON.parse(all.map(n => parts.get(n)).join(''));
              const result = await importRecords(records);
              done.add(id);
              setStatus(`✓ ${records[0]?.scout ?? ''}: ${result}`);
            } catch (e) { batches.delete(id); setStatus(`⚠ Nothing was imported. ${(e as Error).message}`); }
          }
        }
      }
      if (!stopped) timer = window.setTimeout(scan, 120);
    };
    (async () => {
      try {
        const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } });
        if (stopped) return s.getTracks().forEach(t => t.stop());
        stream = s;
        video.current!.srcObject = s;
        await video.current!.play();
        setStatus('Hold a QR code up to the camera.');
        scan();
      } catch { setStatus('⚠ Camera unavailable. Allow camera access, or use a file instead.'); }
    })();
    return () => { stopped = true; clearTimeout(timer); stream?.getTracks().forEach(t => t.stop()); };
  }, []);
  return <div className="space-y-2">
    <video ref={video} muted playsInline className="w-full rounded-xl" />
    <p role="status">{status}</p>
  </div>;
}

function ReplacedCopies() {
  const copies = useLiveQuery(() => db.replaced.toArray(), []);
  if (!copies?.length) return null;
  return <details className="card">
    <summary>Replaced versions ({copies.length})</summary>
    {copies.map(({ key, record: r }) => <div key={key} className="border-t border-line py-2 text-sm">
      <p>{r.type}, team {r.team ?? '–'}, {r.match ? matchName(r.match) : 'no match'}, {r.scout}, {new Date(r.updatedAt).toLocaleString()}</p>
      <p className="text-muted break-words">{JSON.stringify(r.data)}{r.deletedAt ? ' (deleted)' : ''}</p>
      <button className="btn-quiet" onClick={() => restore(r).then(ok => { if (!ok) alert('A newer entry exists for this team and match. Delete it first.'); }, () => alert('Could not restore.'))}>Restore this version</button>
    </div>)}
  </details>;
}

export default function Transfer() {
  const lead = useLiveQuery(() => db.settings.get('me'), [])?.role === 'lead';
  const [scanning, setScanning] = useState(false);
  const [msg, setMsg] = useState('');
  const day = new Date().toLocaleDateString('en-CA'); // local date
  const backup = async () => download(`titanscout-${day}.json`, JSON.stringify({ app: 'titanscout', records: await exportable(), replaced: await db.replaced.toArray() }), 'application/json');
  const csv = async () => download(`titanscout-${day}.csv`, '\ufeff' + toCsv(await exportable()), 'text/csv;charset=utf-8');
  const load = async (file?: File) => {
    if (!file) return;
    try { const f = JSON.parse(await file.text()); setMsg('✓ ' + await importRecords(f.records, f.replaced)); }
    catch (e) { setMsg(`⚠ Nothing was imported. ${(e as Error).message}`); }
  };
  return <div className="grid gap-4 lg:grid-cols-2 items-start">
    <Send />
    {lead && <ReplacedCopies />}
    {lead && <div className="card space-y-3">
      <h2 className="heading">Receive by QR (lead laptop)</h2>
      <button className="btn-quiet w-full" onClick={() => setScanning(!scanning)}>{scanning ? 'Stop camera' : 'Start camera'}</button>
      {scanning && <Scanner />}
    </div>}
    <div className="card space-y-3">
      <h2 className="heading">Files</h2>
      <button className="btn w-full" onClick={backup}>Download backup (JSON)</button>
      <button className="btn-quiet w-full" onClick={csv}>Download CSV</button>
      {lead && <label className="block text-muted">Import a backup
        <input type="file" accept=".json,application/json" className="field mt-1" onChange={e => { load(e.target.files?.[0]); e.target.value = ''; }} />
      </label>}
      <p role="status">{msg}</p>
    </div>
  </div>;
}
