import { useEffect, useMemo, useState } from 'react';
import { Trophy } from 'lucide-react';
import { useQuery } from '@apollo/client/react';
import { SeasonsDocument } from '../../api/generated/graphql';
import { mergeSeasonPages } from '../dashboard/season-pages';
import { useResource } from '../../hooks/use-resource';
import { request, segment } from '../../api/http';
import { pagePath, type Page } from '../../api/page';
import { MediaImage, mediaUrl } from '../../components/MediaImage';
import { C } from '../../theme/theme';
import { isAdmin } from '../../utils/league';
import type { Account } from '../accounts/models';
import type { ScheduledMatch } from './models';
import { EditMatchModal } from './schedule-setup';
import { MatchDetailsModal } from './MatchDetailsModal';

// ============ PLAYOFFS / BRACKET VIEW ============
// Reads the same scheduled_matches rows as the SCHEDULE tab but only matches
// where matchType='playoff'. Groups by playoffRound and renders each round
// as a column, left-to-right in the order their rounds first appear in the
// data. No auto-advance for v1 — admin creates the next round's matches by
// hand once winners are known, same as regular scheduling.

type MatchTeam = { id: string; name: string; tag: string; color: string | null; logoUrl?: string | null };
type MatchSummary = Omit<ScheduledMatch, 'notes'> & { notesUrl: string; homeTeam: MatchTeam | null; awayTeam: MatchTeam | null };
type SchedulePage = Page<MatchSummary>;

export const PlayoffsView = ({ account }: { account: Account | null }) => {
  const [seasonPageError, setSeasonPageError] = useState('');
  const [season, setSeason] = useState('');
  const seasonQuery = useQuery(SeasonsDocument, { variables: { after: null } });
  const allSeasons = seasonQuery.data?.seasons.nodes ?? [];
  useEffect(() => {
    if (!seasonQuery.data?.seasons.pageInfo.hasNextPage || !seasonQuery.data.seasons.pageInfo.endCursor) return;
    void seasonQuery.fetchMore({
      variables: { after: seasonQuery.data.seasons.pageInfo.endCursor },
      updateQuery: (before, { fetchMoreResult }) => ({ seasons: mergeSeasonPages(before.seasons, fetchMoreResult.seasons) }),
    }).catch((error: unknown) => { setSeasonPageError(error instanceof Error ? error.message : 'Could not load seasons.'); });
  }, [seasonQuery.data?.seasons.pageInfo.endCursor, seasonQuery.data?.seasons.pageInfo.hasNextPage, seasonQuery.fetchMore]);

  // Pull every scheduled match for the chosen season, then filter to playoffs
  // client-side. Keeps the server API simple — same endpoint the schedule uses.
  const path = season ? `/api/schedule?season=${segment(season)}` : null;
  const page = useResource(async () => {
    if (!path) return;
    const nodes: MatchSummary[] = [];
    let after: string | null = null;
    let last: SchedulePage | undefined;
    do {
      last = await request<SchedulePage>(pagePath(path, after));
      nodes.push(...last.nodes);
      after = last.pageInfo.hasNextPage ? last.pageInfo.endCursor : null;
    } while (after);
    return { ...last!, nodes };
  }, [path]);
  const { loading, error: loadError, reload } = page;
  const matches = useMemo(() => (page.data?.nodes ?? []).filter(m => m.matchType === 'playoff'), [page.data]);

  // Only offer seasons that actually have at least one playoff match so the
  // dropdown isn't full of regular-season-only entries.
  const [seasonsWithPlayoffs, setSeasonsWithPlayoffs] = useState<Set<string>>(new Set());
  useEffect(() => {
    // We'd need a per-season fetch to know which seasons contain playoff
    // matches up front; instead we add the current season to the set when
    // it turns out to have any, and remove it when it has none. The dropdown
    // starts with every season so the admin can switch to seed new brackets.
    if (!season) return;
    setSeasonsWithPlayoffs(prev => {
      const next = new Set(prev);
      if (matches.length > 0) next.add(season);
      else next.delete(season);
      return next;
    });
  }, [season, matches.length]);

  const seasons = [...new Set([...allSeasons, ...seasonsWithPlayoffs])];
  useEffect(() => {
    if (!season && seasons.length > 0) setSeason(seasons[0]!);
  }, [seasons, season]);

  // Group matches by round, keeping the order rounds first appear so admins
  // can lay out the bracket in whatever order they create (QF → SF → F).
  const roundsInOrder = useMemo(() => {
    const seen: string[] = [];
    const groups: Record<string, MatchSummary[]> = {};
    for (const m of matches) {
      const round = m.playoffRound?.trim() || 'Unassigned';
      if (!groups[round]) { groups[round] = []; seen.push(round); }
      groups[round]!.push(m);
    }
    // Sort matches within each round by scheduledDate (null-last), then id.
    for (const round of seen) {
      groups[round]!.sort((a, b) => {
        if (a.scheduledDate && b.scheduledDate) return a.scheduledDate - b.scheduledDate;
        if (a.scheduledDate) return -1;
        return b.scheduledDate ? 1 : a.id.localeCompare(b.id);
      });
    }
    return seen.map(round => ({ round, matches: groups[round]! }));
  }, [matches]);

  const [editingTeams, setEditingTeams] = useState<MatchTeam[]>([]);
  const [editing, setEditing] = useState<ScheduledMatch | null>(null);
  const [viewingMatchId, setViewingMatchId] = useState<string | null>(null);
  const [editError, setEditError] = useState('');
  const isAdminUser = isAdmin(account);

  const openEdit = (match: MatchSummary) => {
    setEditError('');
    setEditingTeams([match.homeTeam, match.awayTeam].filter((t): t is MatchTeam => !!t));
    setEditing({ ...match, notes: '', streamUrl: match.streamUrl ?? null });
  };

  return (
    <div>
      <div className="mb-4 flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-3">
          <Trophy size={22} style={{ color: C.goldLight }} />
          <h1 className="font-display text-2xl tracking-wider" style={{ color: C.brandNavyDeep, letterSpacing: '0.2em' }}>PLAYOFFS</h1>
        </div>
        {seasons.length > 0 && (
          <select value={season} onChange={(e) => setSeason(e.target.value)}
            className="px-3 py-1.5 font-mono text-xs rounded"
            style={{ background: C.white, border: `1px solid ${C.navyLight}`, color: C.brandNavy }}>
            {seasons.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        )}
      </div>

      {(loadError || editError || seasonPageError || seasonQuery.error) && (
        <p role="alert" className="mb-3 font-mono text-xs" style={{ color: C.redLight }}>
          {loadError || editError || seasonPageError || seasonQuery.error?.message}
          <button onClick={() => { void reload(); }} className="ml-2 underline">Retry</button>
        </p>
      )}
      {loading || seasonQuery.loading ? (
        <div className="text-center py-8 font-mono text-sm" style={{ color: `${C.brandNavy}77` }}>Loading bracket...</div>
      ) : (roundsInOrder.length === 0 ? (
        <div className="text-center py-10 font-mono text-sm rounded" style={{ color: `${C.brandNavy}77`, background: `${C.navyLight}11`, border: `1px dashed ${C.navyLight}44` }}>
          No playoff matches scheduled for this season.
          {isAdminUser && ' Go to the SCHEDULE tab, click ADD MATCH, and choose Match Type: PLAYOFF to start a bracket.'}
        </div>
      ) : (
        <div className="overflow-x-auto pb-3">
          <div className="flex gap-4 items-start" style={{ minWidth: 'fit-content' }}>
            {roundsInOrder.map(({ round, matches: roundMatches }) => (
              <div key={round} className="shrink-0 flex flex-col gap-3" style={{ minWidth: 260 }}>
                <div className="font-display tracking-widest text-sm text-center px-3 py-1.5 rounded" style={{
                  background: `${C.gold}22`, color: C.goldLight, border: `1px solid ${C.gold}44`,
                  letterSpacing: '0.2em',
                }}>
                  {round.toUpperCase()}
                </div>
                <div className="flex flex-col justify-around gap-6 flex-1">
                  {roundMatches.map(m => (
                    <BracketCard
                      key={m.id}
                      match={m}
                      isAdminUser={isAdminUser}
                      onEdit={() => openEdit(m)}
                      onViewResult={() => { if (m.linkedMatchId) setViewingMatchId(m.linkedMatchId); }}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}

      {editing && (
        <EditMatchModal
          match={editing}
          allTeams={editingTeams}
          account={account}
          onClose={() => setEditing(null)}
          onSaved={() => { void reload(); }}
        />
      )}
      {viewingMatchId && (
        <MatchDetailsModal
          matchId={viewingMatchId}
          account={account}
          onClose={() => setViewingMatchId(null)}
          onDeleted={() => { setViewingMatchId(null); void reload(); }}
        />
      )}
    </div>
  );
};

// Compact bracket match card: two rows for home + away, score on the right,
// EDIT / VIEW RESULT affordances underneath for admins.
const BracketCard = ({ match, isAdminUser, onEdit, onViewResult }: {
  match: MatchSummary; isAdminUser: boolean; onEdit: () => void; onViewResult: () => void;
}) => {
  const played = (match.status === 'completed' || match.status === 'forfeit') && match.homeScore !== null && match.awayScore !== null;
  const homeWon = played && (match.homeScore ?? 0) > (match.awayScore ?? 0);
  const awayWon = played && (match.awayScore ?? 0) > (match.homeScore ?? 0);
  const row = (team: MatchTeam | null, score: number | null, won: boolean, color: string) => (
    <div className="flex items-center gap-2 px-2 py-1.5" style={{
      background: won ? `${color}22` : 'transparent',
      borderLeft: `3px solid ${color}`,
    }}>
      {team?.logoUrl ? (
        <MediaImage src={mediaUrl(team.logoUrl)} alt={team.name} className="w-6 h-6 rounded shrink-0 object-contain" />
      ) : (
        <div className="w-6 h-6 rounded shrink-0 flex items-center justify-center font-mono text-[9px]"
          style={{ background: color, color: C.onColor }}>{team?.tag?.slice(0, 2) || '?'}</div>
      )}
      <span className="flex-1 truncate font-heading tracking-wider text-xs"
        style={{ color: C.brandNavy, fontWeight: won ? 700 : 500 }}>
        {team?.tag || 'TBD'}
      </span>
      <span className="font-display text-sm tabular-nums" style={{
        color: won ? color : `${C.brandNavy}88`, fontWeight: won ? 700 : 400,
      }}>
        {played ? score : '—'}
      </span>
    </div>
  );
  const homeColor = match.homeTeam?.color || C.brandNavy;
  const awayColor = match.awayTeam?.color || C.brandNavy;
  return (
    <div className="rounded-lg overflow-hidden" style={{ background: C.white, border: `1px solid ${C.navyLight}44`, boxShadow: `0 1px 3px ${C.brandNavy}0f` }}>
      {row(match.homeTeam, match.homeScore, homeWon, homeColor)}
      {row(match.awayTeam, match.awayScore, awayWon, awayColor)}
      <div className="flex items-center gap-1 px-2 py-1.5" style={{ borderTop: `1px solid ${C.navyLight}22`, background: `${C.navyLight}11` }}>
        <span className="font-mono text-[9px] flex-1" style={{ color: `${C.brandNavy}88` }}>
          {match.scheduledDate ? new Date(match.scheduledDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : 'TBD'}
          {' · '}
          <span style={{ color: match.status === 'completed' ? C.green : (match.status === 'forfeit' ? C.redLight : `${C.brandNavy}66`) }}>
            {match.status?.toUpperCase() || 'SCHEDULED'}
          </span>
        </span>
        {match.linkedMatchId && (
          <button onClick={onViewResult} className="font-mono text-[9px] px-2 py-0.5 rounded"
            style={{ background: `${C.green}22`, color: C.greenLight, border: `1px solid ${C.green}44` }}>
            VIEW
          </button>
        )}
        {isAdminUser && (
          <button onClick={onEdit} className="font-mono text-[9px] px-2 py-0.5 rounded"
            style={{ background: `${C.navyLight}cc`, color: C.brandNavy }}>
            EDIT
          </button>
        )}
      </div>
    </div>
  );
};
