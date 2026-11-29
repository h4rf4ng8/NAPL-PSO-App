import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBracket, type BracketMatch } from '../src/features/matches/bracket';

const match = (id: string, week: number, home: string, away: string, extra: Partial<BracketMatch> = {}): BracketMatch => ({
  id, week, homeTeamId: home, awayTeamId: away, scheduledDate: null, matchType: 'regular', playoffRound: null,
  status: 'scheduled', homeScore: null, awayScore: null, ...extra,
});
const done = (home: number, away: number): Partial<BracketMatch> => ({ status: 'completed', homeScore: home, awayScore: away });
const teams = (bracket: ReturnType<typeof buildBracket>) => bracket && {
  rounds: bracket.rounds.map(r => [r.name, r.games.map(g => [g.home, g.away, g.match?.id ?? null])]),
  third: bracket.third && [bracket.third.home, bracket.third.away, bracket.third.match?.id ?? null],
  champion: bracket.champion,
};

test('regular-season matches make no bracket', () => {
  assert.equal(buildBracket([match('a', 1, 'k', 'b')], false), null);
});

test('4-team playoff season by week: semis feed a projected final and third-place game', () => {
  const semis = [match('sf1', 1, 'knights', 'squires', { ...done(3, 1), scheduledDate: 1 }), match('sf2', 1, 'bastard', 'critical', { scheduledDate: 2 })];
  assert.deepEqual(teams(buildBracket(semis, true)), {
    rounds: [['Semifinals', [['knights', 'squires', 'sf1'], ['bastard', 'critical', 'sf2']]], ['Final', [['knights', null, null]]]],
    third: ['squires', null, null],
    champion: null,
  });
});

test('week-2 matches split into final and third place from semifinal results, and the final crowns a champion', () => {
  const games = [
    match('sf1', 1, 'knights', 'squires', { ...done(3, 1), scheduledDate: 1 }),
    match('sf2', 1, 'bastard', 'critical', { ...done(0, 2), scheduledDate: 2 }),
    match('third', 2, 'squires', 'bastard', { ...done(2, 1), scheduledDate: 3 }),
    match('final', 2, 'critical', 'knights', { ...done(1, 4), scheduledDate: 4 }),
  ];
  assert.deepEqual(teams(buildBracket(games, true)), {
    rounds: [['Semifinals', [['knights', 'squires', 'sf1'], ['bastard', 'critical', 'sf2']]], ['Final', [['critical', 'knights', 'final']]]],
    third: ['squires', 'bastard', 'third'],
    champion: 'knights',
  });
});

test('labeled playoff games inside a regular season ignore the regular games', () => {
  const games = [
    match('reg', 3, 'knights', 'squires', done(2, 2)),
    match('f', 9, 'knights', 'critical', { matchType: 'playoff', playoffRound: 'Final' }),
    match('s1', 8, 'knights', 'squires', { matchType: 'playoff', playoffRound: 'Semifinal', ...done(1, 0) }),
    match('s2', 8, 'critical', 'bastard', { matchType: 'playoff', playoffRound: 'Semifinal', ...done(5, 4) }),
    match('t', 9, 'squires', 'bastard', { matchType: 'playoff', playoffRound: 'Third place' }),
  ];
  const bracket = teams(buildBracket(games, false));
  assert.deepEqual(bracket?.rounds.at(-1), ['Final', [['knights', 'critical', 'f']]]);
  assert.deepEqual(bracket?.third, ['squires', 'bastard', 't']);
});

test('a drawn playoff match advances nobody', () => {
  const bracket = buildBracket([match('sf1', 1, 'a', 'b', done(1, 1)), match('sf2', 1, 'c', 'd')], true);
  assert.deepEqual(bracket?.rounds[1]?.games[0], { match: null, home: null, away: null, winner: null, loser: null });
});

test('an 8-team tourney opens with quarterfinals and keeps each semi beside its feeders', () => {
  const qf = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const games = [0, 1, 2, 3].map(i => match(`qf${i}`, 1, qf[i * 2]!, qf[i * 2 + 1]!, { ...done(2, 0), scheduledDate: i }));
  games.push(match('sfB', 2, 'e', 'g', { scheduledDate: 10 }), match('sfA', 2, 'a', 'c', { scheduledDate: 11 }));
  const bracket = teams(buildBracket(games, true));
  assert.deepEqual(bracket?.rounds.map(r => r[0]), ['Quarterfinals', 'Semifinals', 'Final']);
  assert.deepEqual(bracket?.rounds[1]?.[1], [['a', 'c', 'sfA'], ['e', 'g', 'sfB']]);
});

test('both week-2 games entered before the semis finish: the earlier one is the third-place game', () => {
  const games = [
    match('sf1', 1, 'a', 'b', { scheduledDate: 1 }), match('sf2', 1, 'c', 'd', { scheduledDate: 2 }),
    match('third', 2, 'b', 'd', { scheduledDate: 3 }), match('final', 2, 'a', 'c', { scheduledDate: 4 }),
  ];
  const bracket = teams(buildBracket(games, true));
  assert.deepEqual(bracket?.rounds.at(-1), ['Final', [['a', 'c', 'final']]]);
  assert.deepEqual(bracket?.third, ['b', 'd', 'third']);
});
