import { ChevronLeft, ChevronRight, Crown, LogOut, Moon, Sun } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Account } from '../accounts/models';
import type { News } from '../content/models';
import type { VotingPeriod } from '../voting/models';
import { ASL_LOGO_SRC } from '../../assets/asl-logos';
import type { ThemeMode } from '../../theme/theme';
import { isAdmin } from '../../utils/league';
import { DISCORD_URL, menuGroups } from './menu';

interface Props {
  account: Account; season: string; setSeason: (season: string) => void;
  allSeasons: string[]; tickerNews: Pick<News, 'id' | 'title' | 'type' | 'pinned'>[]; view: string; setView: (view: string) => void;
  currentVotingPeriod: Pick<VotingPeriod, 'id' | 'closesAt' | 'status'> | null; onLogout: () => void; theme: ThemeMode; toggleTheme: () => void;
}
export function Header({ account, season, setSeason, allSeasons, tickerNews, view, setView, currentVotingPeriod, onLogout, theme, toggleTheme }: Props) {
  const [moreOpen, setMoreOpen] = useState(false);
  const moreBtnRef = useRef<HTMLButtonElement>(null);
  const [morePos, setMorePos] = useState({ top: 0, right: 0 });
  useEffect(() => {
    if (!moreOpen) return;
    const close = () => setMoreOpen(false);
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      close();
      moreBtnRef.current?.focus();
    };
    addEventListener('keydown', key);
    addEventListener('resize', close);
    addEventListener('scroll', close, true);
    return () => { removeEventListener('keydown', key); removeEventListener('resize', close); removeEventListener('scroll', close, true); };
  }, [moreOpen]);
  const items = menuGroups({ admin: isAdmin(account), voting: currentVotingPeriod !== null }).flatMap(group => group.items);
  const mainTabs = items.filter(item => !item.more);
  const moreTabs = items.filter(item => item.more);

  return (
    <div className="sticky top-0 z-30">
      <div className="asl-header">
        <div className="max-w-6xl mx-auto px-4 py-2 flex items-center gap-3">
          <button type="button" className="asl-brand" onClick={() => setView('home')} aria-label="ASL main menu">
            <img src={ASL_LOGO_SRC} alt="" width={26} height={40} />
            <span className="text-left">
              <span className="asl-wordmark">ASL</span>
              <span className="asl-sublabel hidden sm:block">ALLIANCE STRIKERS LEAGUE</span>
            </span>
          </button>
          <div className="ml-auto flex items-center gap-2">
            <select value={season} onChange={(e) => setSeason(e.target.value)} className="asl-control" aria-label="Season">
              <option value="all">ALL TIME</option>
              {allSeasons.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
            <div className="asl-user-chip hidden sm:flex items-center gap-1.5">
              <span className="asl-online" aria-hidden="true" />
              @{account.username}
              {isAdmin(account) && <Crown size={11} style={{ color: '#d8b858' }} aria-label="Admin" />}
            </div>
            <button type="button" onClick={toggleTheme} className="asl-control"
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            >{theme === 'dark' ? <Sun size={13} /> : <Moon size={13} />}</button>
            <a href={DISCORD_URL} target="_blank" rel="noopener noreferrer" title="Join the ASL Discord" className="asl-control discord">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418Z"/>
              </svg>
              <span className="hidden sm:inline">DISCORD</span>
            </a>
            <button type="button" onClick={onLogout} className="asl-control exit"><LogOut size={12} aria-hidden="true" /> EXIT</button>
          </div>
        </div>
      </div>

      {/* Scrolling news wire (hides when there's no news) */}
      {tickerNews.length > 0 && (
        <div className="asl-ticker">
          <span className="asl-ticker-label">ASL WIRE</span>
          <div className="asl-ticker-window">
            <div className="asl-ticker-track">
              {[...tickerNews, ...tickerNews].map((n, i) => (
                <span key={i}>{n.title || 'NEWS'}</span>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* The home screen is the menu itself; every other screen gets a strip back to it. */}
      {view !== 'home' && (
        <div className="asl-nav-bar">
          <div className="max-w-6xl mx-auto px-3 flex items-stretch overflow-x-auto">
            <button type="button" onClick={() => { setView('home'); setMoreOpen(false); }} className="asl-back">
              <ChevronLeft size={14} aria-hidden="true" /> MENU
            </button>
            {mainTabs.map(t => {
              const active = view === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => { setView(t.id); setMoreOpen(false); }}
                  aria-current={active ? 'page' : undefined}
                  className={`asl-nav-tab ${active ? 'active' : ''}`}
                >
                  <t.icon size={13} aria-hidden="true" /> {t.label}
                </button>
              );
            })}
            {/* MORE uses fixed positioning (anchored to the button) because the
                strip's overflow-x-auto would otherwise clip an absolute dropdown. */}
            <div className="relative flex">
              <button
                ref={moreBtnRef}
                type="button"
                aria-expanded={moreOpen}
                onClick={() => {
                  if (!moreOpen && moreBtnRef.current) {
                    const r = moreBtnRef.current.getBoundingClientRect();
                    setMorePos({ top: r.bottom, right: window.innerWidth - r.right });
                  }
                  setMoreOpen(o => !o);
                }}
                className={`asl-nav-tab ${moreTabs.some(t => t.id === view) ? 'active' : ''}`}
              >
                MORE <ChevronRight size={13} style={{ transform: 'rotate(90deg)' }} aria-hidden="true" />
              </button>
              {moreOpen && (
                <>
                  <div className="fixed inset-0" style={{ zIndex: 2_147_483_646 }} onClick={() => setMoreOpen(false)} />
                  <div className="asl-more" style={{ top: morePos.top, right: morePos.right }}>
                    {moreTabs.map(t => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => { setView(t.id); setMoreOpen(false); }}
                        aria-current={view === t.id ? 'page' : undefined}
                        className={`fifa-sub-row${view === t.id ? ' active' : ''}`}
                      >
                        <span><t.icon size={15} aria-hidden="true" /> {t.label}</span><span aria-hidden="true">›</span>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
