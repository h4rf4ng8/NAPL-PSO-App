import type { ScheduledMatch } from './models';

// Round names admins can use. Rounds are counted back from the final, so the
// same code draws a 4-team playoff or an 8/16-team tourney.
export const PLAYOFF_ROUNDS = ['Round of 16', 'Quarterfinal', 'Semifinal', 'Final', 'Third place'] as const;

export type BracketMatch = Pick<ScheduledMatch, 'id' | 'week' | 'homeTeamId' | 'awayTeamId' | 'scheduledDate' | 'matchType' | 'playoffRound' | 'status' | 'homeScore' | 'awayScore'>;
// One tie between two teams in a round: a single match, or home-and-away legs
// (plus an optional decider) settled on aggregate.
export interface BracketGame<M extends BracketMatch = BracketMatch> {
  legs: M[];
  home: string | null; away: string | null;
  homeScore: number | null; awayScore: number | null;
  winner: string | null; loser: string | null;
}
export interface Bracket<M extends BracketMatch = BracketMatch> { rounds: { name: string; games: BracketGame<M>[] }[]; third: BracketGame<M> | null; champion: string | null }

const THIRD = -1;
// Rounds before the final: 0 = final, 1 = semis, 2 = quarters, 3 = round of 16.
function depthOfLabel(label: string): number | null {
  const text = label.toLowerCase();
  if (/third|3rd/.test(text)) return THIRD;
  if (/semi/.test(text)) return 1;
  if (/quarter/.test(text)) return 2;
  if (/16/.test(text)) return 3;
  return /final/.test(text) ? 0 : null;
}

// A leg named like "Final (TBD)" or "Decider (if needed)" only counts once played.
export const isOptionalLeg = (match: BracketMatch) => /tbd|if needed|decider|tie ?break/i.test(match.playoffRound ?? '');

export const roundName = (depth: number): string =>
  ['Final', 'Semifinals', 'Quarterfinals', 'Round of 16'][depth] ?? `Round of ${2 ** (depth + 1)}`;

const played = (m: BracketMatch) => (m.status === 'completed' || m.status === 'forfeit') && m.homeScore !== null && m.awayScore !== null;

const byDate = (a: BracketMatch, b: BracketMatch) =>
  Number(isOptionalLeg(a)) - Number(isOptionalLeg(b)) || (a.scheduledDate ?? Infinity) - (b.scheduledDate ?? Infinity) || a.id.localeCompare(b.id);

// Adds up the legs; the tie is settled once every required leg is played and
// the aggregate isn't level.
function tie<M extends BracketMatch>(legs: M[], home: string | null, away: string | null): BracketGame<M> {
  const first = legs[0];
  const [h, a] = first ? [first.homeTeamId, first.awayTeamId] : [home, away];
  const done = legs.filter(played);
  const goals = (team: string | null) => done.reduce((sum, m) => sum + (m.homeTeamId === team ? m.homeScore! : (m.awayTeamId === team ? m.awayScore! : 0)), 0);
  const homeScore = done.length > 0 ? goals(h) : null, awayScore = done.length > 0 ? goals(a) : null;
  const settled = legs.length > 0 && legs.every(m => played(m) || isOptionalLeg(m)) && homeScore !== awayScore;
  const homeWon = settled && homeScore! > awayScore!;
  return {
    legs, home: h, away: a, homeScore, awayScore,
    winner: settled ? (homeWon ? h : a) : null,
    loser: settled ? (homeWon ? a : h) : null,
  };
}

// Builds the bracket for one season from its playoff matches. In a playoffs
// season (e.g. "S1 Playoffs") with no tagged matches, every match counts and
// takes its round from its week.
export function buildBracket<M extends BracketMatch>(matches: M[], playoffSeason: boolean): Bracket<M> | null {
  const tagged = matches.filter(m => m.matchType === 'playoff' || m.playoffRound);
  // eslint-disable-next-line unicorn/no-array-sort -- Sort a fresh array while retaining ES2022 browser support.
  const pool = (!playoffSeason || tagged.length > 0 ? tagged : [...matches]).sort(byDate);
  if (pool.length === 0) return null;

  // Group legs between the same two teams, then place each group in a round.
  const pairKey = (m: BracketMatch) => m.homeTeamId < m.awayTeamId ? `${m.homeTeamId}|${m.awayTeamId}` : `${m.awayTeamId}|${m.homeTeamId}`;
  const depth = new Map<string, number>();
  const groups = new Map<string, M[]>();
  for (const m of pool) {
    const labeled = depthOfLabel(m.playoffRound ?? '');
    const key = `${labeled ?? `w${m.week}`}:${pairKey(m)}`;
    groups.set(key, [...(groups.get(key) ?? []), m]);
    if (labeled !== null) depth.set(key, labeled);
  }
  // Week fallback for unnamed rounds: the first week's tie count sets the
  // opening round (2 ties = semis), and each later week is one round closer.
  const unlabeled: string[] = [];
  for (const key of groups.keys()) if (!depth.has(key)) unlabeled.push(key);
  const weekOf = (key: string) => groups.get(key)![0]!.week;
  // eslint-disable-next-line unicorn/no-array-sort -- Sort a fresh array while retaining ES2022 browser support.
  const weeks = [...new Set(unlabeled.map(weekOf))].sort((a, b) => a - b);
  const opening = Math.max(0, Math.round(Math.log2(unlabeled.filter(key => weekOf(key) === weeks[0]).length * 2)) - 1);
  for (const key of unlabeled) depth.set(key, Math.max(0, opening - weeks.indexOf(weekOf(key))));

  const ties = [...groups].map(([key, legs]) => ({ depth: depth.get(key)!, game: tie(legs, null, null), unlabeled: unlabeled.includes(key) }));
  // In a week-based final round, the tie between the two semifinal losers is
  // the third-place game; before the semis finish, the earlier tie is.
  const semis = ties.filter(t => t.depth === 1).map(t => t.game);
  const losers = new Set(semis.map(g => g.loser)), winners = new Set(semis.map(g => g.winner));
  const lastWeek = ties.filter(t => t.unlabeled && t.depth === 0);
  if (lastWeek.length > 1 && ties.every(t => t.depth !== THIRD)) {
    const third = lastWeek.find(t => losers.has(t.game.home) && losers.has(t.game.away))
      ?? lastWeek.find(t => !winners.has(t.game.home) && !winners.has(t.game.away));
    if (third) third.depth = THIRD;
  }

  const first = Math.max(0, ...ties.map(t => t.depth));
  const rounds: Bracket<M>['rounds'] = [];
  let previous: BracketGame<M>[] = [];
  for (let d = first; d >= 0; d--) {
    const real = ties.filter(t => t.depth === d).map(t => t.game);
    const feeders = Array.from({ length: 2 ** d }, (_, slot) => previous.slice(slot * 2, slot * 2 + 2).map(g => g.winner));
    // Put each real tie beside the games that feed it, so the lines in the
    // drawing join the right teams; anything left fills open slots in order.
    const placed = feeders.map(teams => {
      const index = real.findIndex(g => teams.some(team => team && (team === g.home || team === g.away)));
      return index === -1 ? null : real.splice(index, 1)[0]!;
    });
    const games = placed.map((game, slot) => game ?? real.shift() ?? tie<M>([], feeders[slot]?.[0] ?? null, feeders[slot]?.[1] ?? null));
    rounds.push({ name: roundName(d), games });
    previous = games;
  }
  const semiGames = rounds.at(-2)?.games ?? [];
  const thirdTie = ties.find(t => t.depth === THIRD)?.game;
  const third = thirdTie ?? (semiGames.length === 2 ? tie<M>([], semiGames[0]?.loser ?? null, semiGames[1]?.loser ?? null) : null);
  return { rounds, third, champion: rounds.at(-1)?.games[0]?.winner ?? null };
}
