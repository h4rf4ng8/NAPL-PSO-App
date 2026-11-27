import { Flag, User } from 'lucide-react';
import { useRef, useState, type KeyboardEvent } from 'react';
import type { Account } from '../accounts/models';
import { ASL_LOGO_SRC } from '../../assets/asl-logos';
import { MediaImage } from '../../components/MediaImage';
import { getCardStatsForSeason } from '../../utils/rankings';
import { DISCORD_URL, type MenuGroup } from './menu';

// Console-style main menu: highlight a bar to open its submenu, pick a
// submenu row to go there. Groups with one destination go straight to it.
export function MenuScreen({ groups, account, season, onJump }: { groups: MenuGroup[]; account: Account; season: string | undefined; onJump: (view: string) => void }) {
  const [selected, setSelected] = useState(0);
  const bars = useRef<HTMLDivElement>(null);
  const index = Math.min(selected, groups.length - 1);
  const items = groups[index]?.items ?? [];
  const move = (event: KeyboardEvent) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const next = (index + (event.key === 'ArrowDown' ? 1 : groups.length - 1)) % groups.length;
    setSelected(next);
    bars.current?.querySelectorAll<HTMLButtonElement>('button')[next]?.focus();
  };
  const pick = (at: number) => {
    const group = groups[at];
    const only = group?.items.length === 1 ? group.items[0] : undefined;
    if (only) onJump(only.id); else setSelected(at);
  };
  const { ranking } = account;
  const cardSeason = account._cardSeason ?? 'all';

  return (
    <section className="fifa-screen" aria-label="Home">
      <div className="fifa-menu-col">
        <div className="fifa-logo">
          <img src={ASL_LOGO_SRC} alt="ASL crest" width={74} height={113} />
          <div>
            <div className="fifa-logo-kicker">ALLIANCE</div>
            <div className="fifa-logo-word">STRIKERS <span>LEAGUE</span></div>
          </div>
        </div>
        <nav className="fifa-menu" aria-label="Main menu">
          <div className="fifa-bars" ref={bars} onKeyDown={move}>
            {groups.map((group, at) => (
              <button key={group.label} type="button" className={`fifa-bar${at === index ? ' selected' : ''}`}
                aria-expanded={group.items.length > 1 ? at === index : undefined}
                onClick={() => pick(at)} onFocus={() => setSelected(at)} onMouseEnter={() => setSelected(at)}>
                {group.label}
              </button>
            ))}
          </div>
          <div className="fifa-sub" style={{ marginTop: `calc(${index} * var(--fifa-step))` }}>
            {items.map(item => (
              <button key={item.id} type="button" className="fifa-sub-row" onClick={() => onJump(item.id)}>
                <span><item.icon size={15} aria-hidden="true" /> {item.label}</span><span aria-hidden="true">›</span>
              </button>
            ))}
          </div>
          <a className="fifa-bar exit" href={DISCORD_URL} target="_blank" rel="noopener noreferrer">Exit to Discord <span aria-hidden="true">↗</span></a>
        </nav>
      </div>

      <section className="fifa-panel" aria-label="Your player">
        <div className="fifa-panel-head">PLAYER PROFILE<span>{cardSeason === 'all' ? 'ALL TIME' : `SEASON ${cardSeason}`}</span></div>
        <div className="fifa-player">
          {account.imageUrl
            ? <MediaImage src={account.imageUrl} alt="" className="fifa-photo" />
            : <div className="fifa-photo" aria-hidden="true" />}
          <div className="min-w-0 flex-1">
            <div className="fifa-kicker">WELCOME BACK</div>
            <div className="fifa-name">{account.username.toUpperCase()}</div>
            <div className="fifa-meta">{account.position} · {account._team?.name ?? 'Free agent'}</div>
          </div>
          <div className="fifa-ovr" title="Overall rating">
            <span>{ranking.ranked ? ranking.score : 'NR'}</span>
            <small>{ranking.ranked ? ranking.tier : 'UNRANKED'}</small>
          </div>
        </div>
        <dl className="fifa-cells">
          {getCardStatsForSeason(account, cardSeason).map(cell => <div key={cell.label}><dt>{cell.label}</dt><dd>{cell.value}</dd></div>)}
        </dl>
        <div className="fifa-actions">
          <button type="button" className="fifa-btn primary" onClick={() => onJump('me')}><User size={16} aria-hidden="true" /> My player card</button>
          <button type="button" className="fifa-btn" onClick={() => onJump('news')}><Flag size={16} aria-hidden="true" /> Latest news</button>
        </div>
      </section>

      <div className="fifa-hints" aria-hidden="true">
        <span>{season ? `SEASON ${season}` : 'ALL TIME'}</span>
        <span className="fifa-keys"><span><kbd>↑↓</kbd>NAVIGATE</span><span><kbd className="go">↵</kbd>SELECT</span></span>
      </div>
    </section>
  );
}
