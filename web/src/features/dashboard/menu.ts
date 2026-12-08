import { BarChart3, BookOpen, Calendar, Crown, Flag, Network, Sparkles, Swords, Trophy, User, Users, type LucideIcon } from 'lucide-react';

export const DISCORD_URL = 'https://discord.gg/XP5jjUp7t';

export interface MenuItem { id: string; label: string; icon: LucideIcon; more?: boolean }
export interface MenuGroup { label: string; items: MenuItem[] }

// One source for every way into a view: the home menu screen shows the groups,
// the header strip shows the items not marked `more`, and MORE lists the rest.
export function menuGroups({ admin, voting }: { admin: boolean; voting: boolean }): MenuGroup[] {
  const groups: MenuGroup[] = [
    { label: 'My Card', items: [
      { id: 'me', label: 'MY CARD', icon: User },
      { id: 'tiers', label: 'TIER PREVIEW', icon: Sparkles, more: true },
    ] },
    { label: 'League', items: [
      { id: 'standings', label: 'STANDINGS', icon: Trophy },
      { id: 'schedule', label: 'SCHEDULE', icon: Calendar },
      { id: 'playoffs', label: 'PLAYOFFS', icon: Network },
      { id: 'leaderboard', label: 'STATS', icon: BarChart3 },
      { id: 'hof', label: 'HALL OF FAME', icon: Crown, more: true },
    ] },
    { label: 'Clubs', items: [
      { id: 'teams', label: 'TEAMS', icon: Users },
      { id: 'transfers', label: 'TRANSFER MARKET', icon: Swords, more: true },
    ] },
    { label: 'Media', items: [
      { id: 'news', label: 'NEWS', icon: Flag },
      ...(voting ? [{ id: 'vote', label: 'VOTE TOTW', icon: Trophy }] : []),
    ] },
    { label: 'Rules', items: [{ id: 'rules', label: 'RULES', icon: BookOpen, more: true }] },
  ];
  if (admin) groups.push({ label: 'Admin', items: [{ id: 'admin', label: 'ADMIN', icon: Crown }] });
  return groups;
}
