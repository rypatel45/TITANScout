import { useRef, useState, type PointerEvent } from 'react';
import { TeamLogo } from './icons';

interface Props {
  mine: { tiers: Record<string, number>; order: number[] };
  all: number[];
  logos: Record<number, string>;
  names: Record<number, string>;
  epa: Record<number, number>;
  onMove: (team: number, zone: number, before?: number) => void; // zone 0 = unranked
}
const NAMES = ['Unranked', 'Tier 1', 'Tier 2', 'Tier 3', 'Do not pick'];

/** Drag with a mouse or by the ⠿ handle on touch. Or tap a team, then tap a list title. */
export default function Board({ mine, all, logos, names, epa, onMove }: Props) {
  const [drag, setDrag] = useState<{ team: number; x: number; y: number; sx: number; sy: number; moved: boolean }>();
  const [picked, setPicked] = useState<number>();
  const [search, setSearch] = useState('');
  const columns = useRef<HTMLDivElement>(null);
  const tap = useRef(false);
  const toggle = (team: number) => setPicked(picked === team ? undefined : team);

  const down = (team: number) => (e: PointerEvent<HTMLDivElement>) => {
    tap.current = e.pointerType !== 'mouse' && !(e.target as HTMLElement).dataset.handle;
    if (tap.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ team, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false });
  };
  const move = (e: PointerEvent) => {
    if (!drag) return;
    if (e.clientY < 80) scrollBy(0, -12);
    if (e.clientY > innerHeight - 110) scrollBy(0, 12);
    if (e.clientX < 40) columns.current?.scrollBy(-14, 0);
    if (e.clientX > innerWidth - 40) columns.current?.scrollBy(14, 0);
    setDrag({ ...drag, x: e.clientX, y: e.clientY, moved: drag.moved || Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 6 });
  };
  const up = (e: PointerEvent) => {
    if (!drag) return;
    setDrag(undefined);
    if (!drag.moved) return setPicked(picked === drag.team ? undefined : drag.team);
    const under = document.elementFromPoint(e.clientX, e.clientY);
    const zone = under?.closest<HTMLElement>('[data-zone]');
    const card = under?.closest<HTMLElement>('[data-team]');
    const target = Number(card?.dataset.team) || undefined;
    if (!zone || target === drag.team) return;
    const to = Number(zone.dataset.zone);
    let before = target;
    if (card && target) {
      const box = card.getBoundingClientRect();
      const others = teamsIn(to).filter(t => t !== drag.team);
      if (e.clientY > box.top + box.height / 2) before = others[others.indexOf(target) + 1];
    }
    onMove(drag.team, to, before);
  };

  const teamsIn = (zone: number) => zone === 0
    ? all.filter(t => !mine.tiers[t]).sort((a, b) => a - b)
    : mine.order.filter(t => mine.tiers[t] === zone);

  const colors = ['bg-muted', 'bg-teal-300', 'bg-yellow-300', 'bg-orange-400', 'bg-pink'];
  const matches = (t: number) => `${t} ${names[t] ?? ''}`.toLowerCase().includes(search.trim().toLowerCase());

  const list = (zone: number) => <section key={zone} data-zone={zone} className="w-[68vw] sm:w-60 md:w-auto md:flex-1 shrink-0 md:shrink min-w-0 snap-start">
    <button className="w-full flex items-center gap-2 px-3 bg-card border border-line rounded-md text-sm font-bold" aria-label={picked ? `Move team ${picked} to ${NAMES[zone]}` : NAMES[zone]}
      onClick={() => { if (picked) { onMove(picked, zone); setPicked(undefined); } }}>
      <span className={`w-2 h-2 rounded-full ${colors[zone]}`} />{NAMES[zone]} <span className="font-normal text-muted">({teamsIn(zone).length})</span>
    </button>
    <div className="mt-2 space-y-2 min-h-32 max-h-[65vh] overflow-y-auto">
      {teamsIn(zone).filter(matches).map(t => <div key={t} data-team={t} tabIndex={0} role="button" aria-pressed={picked === t}
        onPointerDown={down(t)} onClick={() => { if (tap.current) toggle(t); }} onPointerMove={move} onPointerUp={up} onPointerCancel={() => setDrag(undefined)}
        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setPicked(picked === t ? undefined : t); } }}
        className={`flex items-center gap-2 p-2 rounded-md bg-card border select-none cursor-grab ${picked === t ? 'border-pink' : 'border-line'} ${drag?.team === t && drag.moved ? 'opacity-40' : ''}`}>
        <TeamLogo src={logos[t]} />
        <span className="flex-1 min-w-0 leading-tight">
          <b className="block">{t}</b>
          <span className="block truncate text-xs text-muted">{names[t] ?? ''}</span>
          {epa[t] !== undefined && <span className="block text-xs text-muted">EPA {Math.round(epa[t] * 10) / 10}</span>}
        </span>
        <span data-handle="1" className="touch-none px-2 py-3 text-muted" aria-hidden="true">⠿</span>
      </div>)}
    </div>
  </section>;

  return <div className="space-y-3">
    <input className="field max-w-sm" placeholder="Search teams…" aria-label="Search teams" value={search} onChange={e => setSearch(e.target.value)} />
    <p className="text-sm text-muted">{picked ? `Team ${picked} selected. Tap a column title to move it.` : 'Drag a team, or tap it and then tap a column title.'}</p>
    <div ref={columns} className="flex items-start gap-3 overflow-x-auto snap-x md:snap-none">{[1, 2, 3, 4, 0].map(list)}</div>
    {drag?.moved && <div className="fixed z-50 pointer-events-none rounded-lg border border-pink bg-card px-4 py-2 font-bold" style={{ left: drag.x + 8, top: drag.y + 8 }}>{drag.team}</div>}
  </div>;
}
