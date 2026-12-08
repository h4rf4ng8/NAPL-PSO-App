import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBracket, type BracketMatch } from '../src/features/matches/bracket';

const match = (id: string, week: number, home: string, away: string, extra: Partial<BracketMatch> = {}): BracketMatch => ({
  id, week, homeTeamId: home, awayTeamId: away, scheduledDate: null, matchType: 'regular', playoffRound: null,
  status: 'scheduled', homeScore: null, awayScore: null, ...extra,
});
const done = (home: number, away: number): Partial<BracketMatch> => ({ status: 'completed', homeScore: home, awayScore: away });
const playoff = (round: string, extra: Partial<BracketMatch> = {}): Partial<BracketMatch> => ({ matchType: 'playoff', playoffRound: round, ...extra });
const teams = (bracket: ReturnType<typeof buildBracket>) => bracket && {
  rounds: bracket.rounds.map(r => [r.name, r.games.map(g => [g.home, g.away, g.legs.map(m => m.id).join('+') || null])]),
  third: bracket.third && [bracket.third.home, bracket.third.away, bracket.third.legs.map(m => m.id).join('+') || null],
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

test('tagged playoff games are used on their own, even in a playoffs season with other matches', () => {
  const games = [
    match('reg', 3, 'knights', 'squires', done(2, 2)),
    match('f', 9, 'knights', 'critical', playoff('Final')),
    match('s1', 8, 'knights', 'squires', playoff('Semifinal', done(1, 0))),
    match('s2', 8, 'critical', 'bastard', playoff('Semifinal', done(5, 4))),
    match('t', 9, 'squires', 'bastard', playoff('Third place')),
  ];
  for (const playoffSeason of [false, true]) {
    const bracket = teams(buildBracket(games, playoffSeason));
    assert.deepEqual(bracket?.rounds.at(-1), ['Final', [['knights', 'critical', 'f']]]);
    assert.deepEqual(bracket?.third, ['squires', 'bastard', 't']);
  }
});

test('a drawn single-match tie advances nobody', () => {
  const bracket = buildBracket([match('sf1', 1, 'a', 'b', done(1, 1)), match('sf2', 1, 'c', 'd')], true);
  assert.deepEqual(bracket?.rounds[1]?.games[0], { legs: [], home: null, away: null, homeScore: null, awayScore: null, winner: null, loser: null });
});

test('S1 Playoffs as entered live: two-leg semis settle on aggregate, and an unplayed "Final (TBD)" decider waits', () => {
  const games = [
    match('bst-sqre', 1, 'BST', 'SQRE', playoff('Semifinal', { ...done(2, 0), scheduledDate: 3 })),
    match('ksg-kght', 1, 'KSG', 'KGHT', playoff('Semifinal', { ...done(2, 8), scheduledDate: 4 })),
    match('sqre-bst', 1, 'SQRE', 'BST', playoff('Semifinal', { ...done(4, 1), scheduledDate: 2 })),
    match('kght-ksg', 1, 'KGHT', 'KSG', playoff('Semifinal', { ...done(3, 1), scheduledDate: 1 })),
    match('f-a', 2, 'SQRE', 'KGHT', playoff('Final')),
    match('f-b', 2, 'KGHT', 'SQRE', playoff('Final')),
    match('f-tbd', 2, 'KGHT', 'SQRE', playoff('Final (TBD)')),
  ];
  const bracket = buildBracket(games, true)!;
  assert.deepEqual(bracket.rounds[0]!.games.map(g => [g.home, g.homeScore, g.awayScore, g.away, g.winner]), [
    ['KGHT', 11, 3, 'KSG', 'KGHT'],
    ['SQRE', 4, 3, 'BST', 'SQRE'],
  ]);
  assert.deepEqual(bracket.rounds[1]!.games[0]!.legs.map(m => m.id), ['f-a', 'f-b', 'f-tbd']);
  assert.deepEqual(teams(bracket)?.third, ['KSG', 'BST', null]);
  assert.equal(bracket.champion, null);

  // Both legs played with a winner on aggregate: the decider is not needed.
  const settled = games.map(m => m.id === 'f-a' ? { ...m, ...done(1, 2) } : (m.id === 'f-b' ? { ...m, ...done(2, 2) } : m));
  assert.equal(buildBracket(settled, true)!.champion, 'KGHT');
  // Level on aggregate: nobody wins until the decider is played.
  const level = settled.map(m => m.id === 'f-b' ? { ...m, ...done(1, 2) } : m);
  assert.equal(buildBracket(level, true)!.champion, null);
  assert.equal(buildBracket(level.map(m => m.id === 'f-tbd' ? { ...m, ...done(0, 1) } : m), true)!.champion, 'SQRE');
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

test('an 8-team tourney opens with quarterfinals and keeps each semi beside its feeders', () => {
  const qf = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const games = [0, 1, 2, 3].map(i => match(`qf${i}`, 1, qf[i * 2]!, qf[i * 2 + 1]!, { ...done(2, 0), scheduledDate: i }));
  games.push(match('sfB', 2, 'e', 'g', { scheduledDate: 10 }), match('sfA', 2, 'a', 'c', { scheduledDate: 11 }));
  const bracket = teams(buildBracket(games, true));
  assert.deepEqual(bracket?.rounds.map(r => r[0]), ['Quarterfinals', 'Semifinals', 'Final']);
  assert.deepEqual(bracket?.rounds[1]?.[1], [['a', 'c', 'sfA'], ['e', 'g', 'sfB']]);
});
