import { useEffect, useRef, useState } from 'react';
import { PAGES } from './pages';
import { Icon, Logo } from './icons';

const MENUS = [
  { label: 'Pick list', ids: ['picks'] },
  { label: 'Scouting', ids: ['match', 'pit', 'check', 'research', 'talk'] },
  { label: 'Data', ids: ['teams', 'transfer'] },
  { label: 'Settings', ids: ['settings'] },
];
const find = (id: string) => PAGES.find(p => p.id === id)!;

/** Laptop and iPad navigation. Phones use the bottom bar. */
export default function TopBar({ current, user }: { current: string; user: string }) {
  const [open, setOpen] = useState(''); // only one menu at a time
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    const outside = (e: Event) => { if (!nav.current?.contains(e.target as Node)) setOpen(''); };
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(''); };
    addEventListener('pointerdown', outside);
    addEventListener('keydown', escape);
    return () => { removeEventListener('pointerdown', outside); removeEventListener('keydown', escape); };
  }, []);
  useEffect(() => setOpen(''), [current]);

  const style = (on: boolean) => `flex items-center gap-2 h-14 px-2 lg:px-3 text-sm font-semibold border-b-2 ${on ? 'border-pink text-pink' : 'border-transparent hover:text-pink'}`;
  return <nav ref={nav} className="hidden md:flex sticky top-0 z-30 items-center gap-1 px-4 bg-bg border-b border-line">
    <a href="#/home" className="flex items-center gap-2 mr-3 lg:mr-8 font-extrabold italic text-lg"><Logo className="w-9 h-9" />TITANSCOUT</a>
    {MENUS.map(m => m.ids.length === 1
      ? <a key={m.label} href={`#/${m.ids[0]}`} className={style(current === m.ids[0])}><Icon id={m.ids[0]} />{m.label}</a>
      : <div key={m.label} className="relative">
        <button aria-expanded={open === m.label} className={style(m.ids.includes(current))} onClick={() => setOpen(open === m.label ? '' : m.label)}><Icon id={m.ids[0]} />{m.label} ▾</button>
        {open === m.label && <div className="absolute left-0 top-full w-52 bg-card border border-line rounded-md py-1">
          {m.ids.map(id => <a key={id} href={`#/${id}`} onClick={() => setOpen('')} className="flex items-center gap-3 px-3 min-h-12 text-sm hover:bg-pink/10"><Icon id={id} />{find(id).label}</a>)}
        </div>}
      </div>)}
    <span className="ml-auto text-sm text-muted truncate">{user && `● ${user}`}</span>
  </nav>;
}
