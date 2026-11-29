import type { ScheduledMatch } from './models';

// Labels admins pick for a playoff match. Rounds are counted back from the
// final, so the same code draws a 4-team playoff or an 8/16-team tourney.
export const PLAYOFF_ROUNDS = ['Round of 16', 'Quarterfinal', 'Semifinal', 'Final', 'Third place'] as const;

export type BracketMatch = Pick<ScheduledMatch, 'id' | 'week' | 'homeTeamId' | 'awayTeamId' | 'scheduledDate' | 'matchType' | 'playoffRound' | 'status' | 'homeScore' | 'awayScore'>;
export interface BracketGame<M extends BracketMatch = BracketMatch> { match: M | null; home: string | null; away: string | null; winner: string | null; loser: string | null }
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

export const roundName = (depth: number): string =>
  ['Final', 'Semifinals', 'Quarterfinals', 'Round of 16'][depth] ?? `Round of ${2 ** (depth + 1)}`;

// A finished match only advances someone when it has a decisive score.
function result(match: BracketMatch | null): { winner: string | null; loser: string | null } {
  if (!match || (match.status !== 'completed' && match.status !== 'forfeit') || match.homeScore === null || match.awayScore === null || match.homeScore === match.awayScore) return { winner: null, loser: null };
  const homeWon = match.homeScore > match.awayScore;
  return { winner: homeWon ? match.homeTeamId : match.awayTeamId, loser: homeWon ? match.awayTeamId : match.homeTeamId };
}

const game = <M extends BracketMatch>(match: M | null, home: string | null, away: string | null): BracketGame<M> =>
  ({ match, home: match?.homeTeamId ?? home, away: match?.awayTeamId ?? away, ...result(match) });

const byDate = (a: BracketMatch, b: BracketMatch) =>
  (a.scheduledDate ?? Infinity) - (b.scheduledDate ?? Infinity) || a.id.localeCompare(b.id);

// Builds the bracket for one season. Matches count when an admin marked them
// as playoff games, or when the whole season is a playoffs season; unlabeled
// matches in such a season take their round from the week they're in.
export function buildBracket<M extends BracketMatch>(matches: M[], playoffSeason: boolean): Bracket<M> | null {
  // eslint-disable-next-line unicorn/no-array-sort -- Sort a fresh array while retaining ES2022 browser support.
  const pool = matches.filter(m => playoffSeason || m.matchType === 'playoff' || m.playoffRound).sort(byDate);
  if (pool.length === 0) return null;

  const depth = new Map<M, number>();
  const unlabeled: M[] = [];
  for (const m of pool) {
    const labeled = depthOfLabel(m.playoffRound ?? '');
    if (labeled === null) unlabeled.push(m); else depth.set(m, labeled);
  }
  // Week fallback: the first week's match count sets the opening round
  // (2 matches = semis), and every later week is one round closer to the final.
  // eslint-disable-next-line unicorn/no-array-sort -- Sort a fresh array while retaining ES2022 browser support.
  const weeks = [...new Set(unlabeled.map(m => m.week))].sort((a, b) => a - b);
  const opening = Math.max(0, Math.round(Math.log2(unlabeled.filter(m => m.week === weeks[0]).length * 2)) - 1);
  for (const m of unlabeled) depth.set(m, Math.max(0, opening - weeks.indexOf(m.week)));

  // In a week-based final round, the match between the two semifinal losers is
  // the third-place game.
  // the third-place game; before the semis finish, the earlier of the two is.
  const semis = pool.filter(m => depth.get(m) === 1).map(result);
  const losers = new Set(semis.map(r => r.loser)), winners = new Set(semis.map(r => r.winner));
  const lastWeek = unlabeled.filter(m => depth.get(m) === 0);
  if (lastWeek.length > 1 && pool.every(m => depth.get(m) !== THIRD)) {
    const third = lastWeek.find(m => losers.has(m.homeTeamId) && losers.has(m.awayTeamId))
      ?? lastWeek.find(m => !winners.has(m.homeTeamId) && !winners.has(m.awayTeamId));
    if (third) depth.set(third, THIRD);
  }

  const first = Math.max(0, ...depth.values());
  const rounds: Bracket<M>['rounds'] = [];
  let previous: BracketGame<M>[] = [];
  for (let d = first; d >= 0; d--) {
    const real = pool.filter(m => depth.get(m) === d);
    const feeders = Array.from({ length: 2 ** d }, (_, slot) => previous.slice(slot * 2, slot * 2 + 2).map(g => g.winner));
    // Put each real match beside the games that feed it, so the lines in the
    // drawing join the right teams; anything left fills open slots in date order.
    const placed = feeders.map(teams => {
      const index = real.findIndex(m => teams.some(team => team === m.homeTeamId || team === m.awayTeamId));
      return index === -1 ? null : real.splice(index, 1)[0]!;
    });
    const games = placed.map((match, slot) => game(match ?? real.shift() ?? null, feeders[slot]?.[0] ?? null, feeders[slot]?.[1] ?? null));
    rounds.push({ name: roundName(d), games });
    previous = games;
  }
  const semiGames = rounds.at(-2)?.games ?? [];
  const thirdMatch = pool.find(m => depth.get(m) === THIRD) ?? null;
  const third = thirdMatch || semiGames.length === 2 ? game(thirdMatch, semiGames[0]?.loser ?? null, semiGames[1]?.loser ?? null) : null;
  return { rounds, third, champion: rounds.at(-1)?.games[0]?.winner ?? null };
}
