import { Trophy } from 'lucide-react';
import { MediaImage, mediaUrl } from '../../components/MediaImage';
import { C } from '../../theme/theme';
import type { Bracket, BracketGame, BracketMatch } from './bracket';
import type { ScheduledMatch } from './models';

type Team = { id: string; name: string; tag: string; color: string | null; logoUrl?: string | null };
type Match = BracketMatch & Pick<ScheduledMatch, 'streamUrl' | 'linkedMatchId'>;
const STATUS: Record<string, string> = { completed: 'FINAL', forfeit: 'FORFEIT' };
const short = (round: string) => ({ Semifinals: 'SF', Quarterfinals: 'QF', 'Round of 16': 'R16-' } as Record<string, string>)[round] ?? '';

// Draws the knockout rounds left to right with connector lines, the
// third-place game underneath, and a banner once the final has a winner.
export function BracketBoard<M extends Match>({ bracket, teams, fmtDate, onView, onEdit }: {
  bracket: Bracket<M>;
  teams: Map<string, Team>;
  fmtDate: (ms: number | null | undefined) => string;
  onView: (linkedMatchId: string) => void;
  onEdit: ((match: M) => void) | null;
}) {
  const champion = bracket.champion ? teams.get(bracket.champion) : undefined;
  const card = (game: BracketGame<M>, label: string, from: [string, string]) => (
    <GameCard game={game} label={label} from={from} teams={teams} fmtDate={fmtDate} onView={onView} onEdit={onEdit} />
  );
  return (
    <div className="space-y-5">
      {champion && (
        <div className="bk-champion" style={{ background: `${C.gold}22`, border: `1px solid ${C.gold}`, color: C.brandNavy }}>
          <Trophy size={28} style={{ color: C.gold }} aria-hidden="true" />
          <div>
            <div className="font-mono text-[10px] tracking-widest" style={{ color: `${C.brandNavy}aa` }}>CHAMPIONS</div>
            <div className="font-display text-3xl tracking-wider">{champion.name.toUpperCase()}</div>
          </div>
        </div>
      )}
      <div className="bk-scroll">
        <div className="bk">
          {bracket.rounds.map((round, r) => {
            const prev = bracket.rounds[r - 1]?.name ?? '';
            const pairs = round.games.length === 1 ? [round.games] : round.games.flatMap((_, i) => i % 2 ? [] : [round.games.slice(i, i + 2)]);
            return (
              <section key={round.name} className="bk-round" aria-label={round.name}>
                <h3 className="bk-round-name font-display tracking-widest" style={{ color: C.brandNavy }}>{round.name.toUpperCase()}</h3>
                <div className="bk-games">
                  {pairs.map((pair, p) => (
                    <div key={p} className={`bk-pair${pair.length === 1 ? ' solo' : ''}`}>
                      {pair.map((game, g) => {
                        const n = p * 2 + g + 1;
                        return (
                          <div key={g} className="bk-slot">
                            {card(game, round.games.length === 1 ? round.name : `${short(round.name)}${n}`, [`Winner ${short(prev)}${n * 2 - 1}`, `Winner ${short(prev)}${n * 2}`])}
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      </div>
      {bracket.third && (
        <section aria-label="Third place">
          <h3 className="bk-round-name font-display tracking-widest" style={{ color: C.brandNavy }}>3RD PLACE</h3>
          {card(bracket.third, 'Third place', ['Loser SF1', 'Loser SF2'])}
        </section>
      )}
    </div>
  );
}

function GameCard<M extends Match>({ game, label, from, teams, fmtDate, onView, onEdit }: {
  game: BracketGame<M>; label: string; from: [string, string]; teams: Map<string, Team>;
  fmtDate: (ms: number | null | undefined) => string; onView: (id: string) => void; onEdit: ((match: M) => void) | null;
}) {
  const { match } = game;
  const status = match ? STATUS[match.status] ?? match.status.toUpperCase() : 'TO BE DECIDED';
  const row = (teamId: string | null, score: number | null | undefined, placeholder: string) => {
    const team = teamId ? teams.get(teamId) : undefined;
    const decided = !!game.winner;
    const won = decided && teamId === game.winner;
    const color = team?.color || C.brandNavy;
    return (
      <div className="bk-team" style={{ opacity: decided && !won ? 0.5 : 1, background: won ? `${C.green}14` : 'transparent' }}>
        <span className="bk-stripe" style={{ background: team ? color : `${C.navyLight}66` }} />
        {team?.logoUrl
          ? <MediaImage src={mediaUrl(team.logoUrl)} alt="" className="bk-logo" />
          : <span className="bk-logo font-display" style={{ background: team ? color : `${C.navyLight}44`, color: C.onColor }}>{team?.tag.slice(0, 3) ?? ''}</span>}
        <span className="min-w-0 flex-1">
          <span className="block font-display tracking-wider truncate" style={{ color: team ? C.brandNavy : `${C.brandNavy}88`, fontSize: 17, lineHeight: 1.1 }}>{team?.tag ?? 'TBD'}</span>
          <span className="block font-heading text-[11px] tracking-wider truncate" style={{ color: `${C.brandNavy}aa` }}>{team?.name ?? placeholder}</span>
        </span>
        <span className="font-display" style={{ fontSize: 24, color: won ? C.brandNavy : `${C.brandNavy}bb`, minWidth: 22, textAlign: 'right' }}>{score ?? ''}</span>
        {won && <span className="sr-only">winner</span>}
      </div>
    );
  };
  return (
    <div className="bk-card" style={{ background: C.white, border: `1px ${match ? 'solid' : 'dashed'} ${C.navyLight}99` }}>
      <div className="bk-card-top font-mono" style={{ color: `${C.brandNavy}bb`, borderBottom: `1px solid ${C.navyLight}44` }}>
        <span style={{ color: C.brandNavy, fontWeight: 700 }}>{label.toUpperCase()}</span>
        <span>{match ? fmtDate(match.scheduledDate) : status}</span>
      </div>
      {row(game.home, match?.homeScore, from[0])}
      {row(game.away, match?.awayScore, from[1])}
      {match && (
        <div className="bk-card-foot font-mono">
          <span style={{ color: `${C.brandNavy}99` }}>{status}</span>
          {match.streamUrl && <a href={mediaUrl(match.streamUrl)} target="_blank" rel="noopener noreferrer" style={{ color: '#7c3aed' }}>▶ WATCH</a>}
          {match.linkedMatchId && <button type="button" onClick={() => onView(match.linkedMatchId!)} style={{ color: C.brandNavy }}>VIEW RESULT</button>}
          {onEdit && <button type="button" onClick={() => onEdit(match)} style={{ color: C.brandNavy }}>EDIT</button>}
        </div>
      )}
    </div>
  );
}
