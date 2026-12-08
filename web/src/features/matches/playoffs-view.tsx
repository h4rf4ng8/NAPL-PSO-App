import { useEffect, useMemo, useState } from 'react';
import { Trophy } from 'lucide-react';
import { useQuery } from '@apollo/client/react';
import { SeasonsDocument } from '../../api/generated/graphql';
import { mergeSeasonPages } from '../dashboard/season-pages';
import { useResource } from '../../hooks/use-resource';
import { request, segment } from '../../api/http';
import { pagePath, type Page } from '../../api/page';
import { C } from '../../theme/theme';
import { isAdmin } from '../../utils/league';
import type { Account } from '../accounts/models';
import type { ScheduledMatch } from './models';
import { EditMatchModal } from './schedule-setup';
import { MatchDetailsModal } from './MatchDetailsModal';
import { buildBracket } from './bracket';
import { BracketBoard } from './bracket-view';

// ============ PLAYOFFS / BRACKET VIEW ============
// Reads the same scheduled_matches rows as the SCHEDULE tab but only matches
// where matchType='playoff' (or every match of a playoffs season such as
// "S1 Playoffs") and draws them as a knockout bracket: round names place the
// games (Quarterfinal / Semifinal / Final / Third place), winners and losers
// show in the next round's slots until the admin creates those matches, and
// the final's winner gets a champions banner.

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
  const bracket = useMemo(() => buildBracket(page.data?.nodes ?? [], isPlayoffSeason(season)), [page.data, season]);
  const teams = useMemo(() => new Map((page.data?.nodes ?? []).flatMap(m => [m.homeTeam, m.awayTeam])
    .filter((team): team is MatchTeam => !!team).map(team => [team.id, team])), [page.data]);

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
      if (bracket) next.add(season);
      else next.delete(season);
      return next;
    });
  }, [season, bracket]);

  const seasons = [...new Set([...allSeasons, ...seasonsWithPlayoffs])];
  useEffect(() => {
    if (!season && seasons.length > 0) setSeason(seasons.find(isPlayoffSeason) ?? seasons[0]!);
  }, [seasons, season]);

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
      ) : (bracket ? (
        <BracketBoard bracket={bracket} teams={teams} onView={setViewingMatchId} onEdit={isAdminUser ? openEdit : null} />
      ) : (
        <div className="text-center py-10 font-mono text-sm rounded" style={{ color: `${C.brandNavy}77`, background: `${C.navyLight}11`, border: `1px dashed ${C.navyLight}44` }}>
          No playoff matches scheduled for this season.
          {isAdminUser && ' Go to the SCHEDULE tab, click ADD MATCH, choose Match Type: PLAYOFF and name the round Semifinal, Final or Third place.'}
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

const isPlayoffSeason = (season: string) => /playoff/i.test(season);
