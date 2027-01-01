// Every screen, grouped in the order an event happens. `bar` = shown in the phone's bottom bar.
export interface Page { id: string; label: string; about: string; stage?: number; bar?: boolean; }

export const STAGES = ['Prepare', 'Qualification matches', 'Alliance selection'];

export const PAGES: Page[] = [
  { id: 'home', label: 'Home', about: 'Your event at a glance.', bar: true },
  { id: 'research', label: 'Research', about: 'Study your assigned teams.', stage: 1 },
  { id: 'pit', label: 'Pit', about: 'Record what each team says it can do.', stage: 1 },
  { id: 'match', label: 'Match', about: 'Count what a robot does.', stage: 2, bar: true },
  { id: 'check', label: 'Quality check', about: 'See whether pit claims hold up.', stage: 2 },
  { id: 'talk', label: 'Talk', about: 'Send someone to visit a team.', stage: 2, bar: true },
  { id: 'teams', label: 'Teams', about: 'Compare and filter every team.', stage: 3 },
  { id: 'picks', label: 'Pick list', about: 'Rank teams and merge the lists.', stage: 3, bar: true },
  { id: 'transfer', label: 'Transfer', about: 'Send records and back them up.' },
  { id: 'settings', label: 'Settings', about: 'Scout name, event and storage.' },
];
