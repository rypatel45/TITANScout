import { db } from './db';

export interface Match { match: number; red: number[]; blue: number[]; }

// Playoffs and finals get their own number ranges, so they never overwrite a qualification record.
const matchNumber = (m: any): number | undefined => m.comp_level === 'qm' ? m.match_number
  : m.comp_level === 'sf' ? 1000 + m.set_number : m.comp_level === 'f' ? 2000 + m.match_number : undefined;
export const matchName = (n: number) => n > 2000 ? `Final ${n - 2000}` : n > 1000 ? `Playoff ${n - 1000}` : `Qual ${n}`;
export interface External { schedule?: Match[]; code?: string; logos?: Record<number, string>; opr?: Record<number, number>; names: Record<number, string>; epa: Record<number, number>; at?: number; }
export const none: External = { names: {}, epa: {} };
/** Fetches what it can. A failed source keeps its old cached values. */
export async function refresh(cacheKey: string, event: string, key: string, cached: External) {
  const old = cached.code === event ? cached : none; // a new code must not keep another event's data
  const next: External = { ...old, code: event, at: Date.now() };
  const errors: string[] = [];
  let loaded = 0;
  const get = async (url: string, headers?: Record<string, string>) => {
    let res = await fetch(url, { headers });
    for (let attempt = 1; attempt < 3 && res.status >= 500; attempt++) {
      await new Promise(done => setTimeout(done, 700 * attempt));
      res = await fetch(url, { headers });
    }
    if (!res.ok) throw new Error(String(res.status));
    return res.json();
  };
  if (key) try {
    const h = { 'X-TBA-Auth-Key': key };
    const list = await get(`https://www.thebluealliance.com/api/v3/event/${event}/teams/simple`, h);
    if (!list.length) throw new Error('no teams for this event code');
    loaded++;
    next.names = Object.fromEntries(list.map((t: any) => [t.team_number, t.nickname]));
    try {
      const all = await get(`https://www.thebluealliance.com/api/v3/event/${event}/matches/simple`, h);
      const side = (a: any) => a.team_keys.map((k: string) => Number(k.slice(3)));
      const found: Match[] = all.filter((m: any) => matchNumber(m)).map((m: any) => ({ match: matchNumber(m)!, red: side(m.alliances.red), blue: side(m.alliances.blue) }));
      if (found.length) next.schedule = found.sort((a, b) => a.match - b.match);
      else errors.push('match schedule (The Blue Alliance lists no matches for this code yet)');
    } catch { errors.push('schedule'); }
    // OPR is The Blue Alliance's own strength estimate, a backup when Statbotics is down.
    try {
      const found = Object.entries((await get(`https://www.thebluealliance.com/api/v3/event/${event}/oprs`, h))?.oprs ?? {});
      if (found.length) next.opr = Object.fromEntries(found.map(([team, value]) => [Number(team.slice(3)), value as number]));
    } catch { errors.push('OPR'); }
    // One request per team. A team without a logo is simply skipped.
    const logos = await Promise.all(list.map(async (t: any) => {
      try {
        const media = await get(`https://www.thebluealliance.com/api/v3/team/frc${t.team_number}/media/${event.slice(0, 4)}`, h);
        const image = media.find((m: any) => m.type === 'avatar')?.details?.base64Image;
        return image ? [[t.team_number, image]] : [];
      } catch { return []; }
    }));
    next.logos = { ...old.logos, ...Object.fromEntries(logos.flat()) };
  } catch (e) { errors.push(`Blue Alliance (${(e as Error).message})`); }
  try {
    const list = await get(`https://api-statbotics.popcornpenguins.com/v3/team_events?event=${event}&limit=1000`);
    // Statbotics has returned total_points both as a number and as { mean }.
    const found = list.flatMap((t: any) => {
      const value = [t.epa?.total_points?.mean, t.epa?.total_points, t.epa?.breakdown?.total_points].find(v => typeof v === 'number');
      return value === undefined ? [] : [[t.team, value]];
    });
    if (!found.length) throw new Error(list.length ? 'unrecognised data' : 'no data for this event code');
    next.epa = Object.fromEntries(found);
    loaded++;
  } catch (e) { errors.push(`Statbotics (${(e as Error).message})`); }
  if (!loaded) return `⚠ Nothing changed. Could not load: ${errors.join(', ') || 'no source'}`;
  await db.drafts.put({ key: cacheKey, value: JSON.stringify(next) });
  return errors.length ? `⚠ Could not load: ${errors.join(', ')}` : '✓ Updated';
}

