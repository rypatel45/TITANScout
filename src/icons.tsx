// Simple line icons, so no icon library is needed.
const PATHS: Record<string, string> = {
  home: 'M3 11l9-8 9 8v10h-6v-6H9v6H3z', match: 'M5 21V4h13l-3 4 3 4H5', pit: 'M14 6a5 5 0 006 6l-9 9-3-3 9-9M4 4l5 5',
  check: 'M4 12l5 5L20 6', research: 'M11 4a7 7 0 100 14 7 7 0 000-14zM16 16l5 5', talk: 'M4 4h16v12H9l-5 4z',
  teams: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', picks: 'M9 6h11M9 12h11M9 18h11M4 6h1M4 12h1M4 18h1',
  transfer: 'M7 4v13M3 13l4 4 4-4M17 20V7M13 11l4-4 4 4', settings: 'M4 7h10M18 7h2M4 17h2M10 17h10M14 4v6M6 14v6',
  more: 'M5 12h1M12 12h1M19 12h1',
};
export const Icon = ({ id, bold }: { id: string; bold?: boolean }) =>
  <svg viewBox="0 0 24 24" className="w-6 h-6 shrink-0" fill="none" stroke="currentColor" strokeWidth={bold ? 2.5 : 1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PATHS[id]} /></svg>;

export const Logo = ({ className }: { className: string }) =>
  <img src="./icon-192.png" alt="Pink Titans logo" className={`rounded-2xl bg-white ${className}`} />;

/** Team avatar from The Blue Alliance (base64 PNG), or an empty square. */
export const TeamLogo = ({ src }: { src?: string }) => src
  ? <img src={`data:image/png;base64,${src}`} alt="" draggable={false} className="w-8 h-8 rounded-md shrink-0" />
  : <span className="w-8 h-8 rounded-md border border-line shrink-0" aria-hidden="true" />;
