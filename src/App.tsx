import { Fragment, lazy, Suspense, useSyncExternalStore } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { db } from './db';
import Form from './Form';
import Login from './Login';
import auth from './config/auth.json';
import TopBar from './TopBar';
import Strategy from './Strategy';
import ErrorBoundary from './ErrorBoundary';
import { Home, Menu, SettingsScreen } from './screens';
import { PAGES, STAGES, type Page } from './pages';
import { Icon, Logo } from './icons';

const Transfer = lazy(() => import('./Transfer'));
const Teams = lazy(() => import('./Teams'));
const Picks = lazy(() => import('./Picks'));
const MORE: Page = { id: 'more', label: 'More', about: 'All other screens.', bar: true };
const subscribe = (cb: () => void) => { addEventListener('hashchange', cb); return () => removeEventListener('hashchange', cb); };

export default function App() {
  const path = useSyncExternalStore(subscribe, () => location.hash.slice(2) || 'home');
  const s = useLiveQuery(() => db.settings.get('me'), []);
  const { needRefresh: [needRefresh], updateServiceWorker } = useRegisterSW();
  const token = useLiveQuery(async () => (await db.drafts.get('auth'))?.value ?? '', []);
  if (!s || token === undefined) return <p className="p-4">Loading…</p>;
  const update = needRefresh && <div className="card flex justify-between items-center">Update ready<button className="btn" onClick={() => updateServiceWorker(true)}>Update</button></div>;
  if (!token || token !== auth[s.role]) return <main className="p-4">{update}<Login /></main>;

  const page = [...PAGES, MORE].find(p => p.id === path) ?? PAGES[0];
  const { id } = page;
  const all = [...PAGES, MORE];

  return <div>
    <TopBar current={id} user={s.scout} />
    {/* Phone bottom bar */}
    <nav className="md:hidden fixed z-20 bottom-0 inset-x-0 flex bg-card border-t border-line pb-[env(safe-area-inset-bottom)]">
      {all.filter(p => p.bar).map(p => {
        const active = p.id === id || (p.id === 'more' && !page.bar);
        return <a key={p.id} href={`#/${p.id}`} aria-current={p.id === id ? 'page' : undefined}
          className={`flex-1 flex flex-col items-center justify-center gap-1 min-h-16 text-xs ${active ? 'text-pink font-bold' : 'text-muted'}`}>
          <Icon id={p.id} bold={active} />{p.label}</a>;
      })}
    </nav>
    <main className="max-w-7xl mx-auto px-4 md:px-10 pt-[calc(env(safe-area-inset-top)+1.25rem)] pb-32 md:pb-12 space-y-6">
      {update}
      {id !== 'home' && <header className="flex items-center gap-4 border-b border-line pb-4">
        <Logo className="w-12 h-12 md:hidden" />
        <div className="flex-1"><h1 className="text-2xl md:text-4xl font-bold leading-tight">{page.label}</h1><p className="text-sm text-muted">{page.about}</p></div>
        {s.event && <p className="hidden sm:block text-right text-sm"><b className="block">{s.event}</b><span className="text-muted">{s.scout}</span></p>}
      </header>}
      <ErrorBoundary key={id}><Suspense fallback={<p>Loading…</p>}>
        {id === 'home' ? <Home s={s} />
          : id === 'more' ? <Menu pages={PAGES.filter(p => !p.bar)} />
          : id === 'settings' ? <SettingsScreen s={s} />
          : id === 'transfer' ? <Transfer />
          : id === 'teams' ? <Teams s={s} />
          : id === 'picks' ? <Picks s={s} />
          : id === 'match' || id === 'pit' ? <Form key={id} type={id} s={s} />
          : id === 'check' || id === 'research' || id === 'talk' ? <Strategy key={id} page={id} s={s} />
          : null}
      </Suspense></ErrorBoundary>
    </main>
  </div>;
}
