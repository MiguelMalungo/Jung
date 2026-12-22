// The frame around the five main sections: content above, tabs at the bottom.
import { NavLink, Outlet } from 'react-router';

function Icon({ name }: { name: 'hoje' | 'conversa' | 'sombras' | 'caminho' | 'eu' }) {
  const common = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" {...common}>
      {name === 'hoje' ? (
        <>
          <circle cx="12" cy="12" r="7.5" />
          <circle cx="12" cy="12" r="2" fill="currentColor" stroke="none" />
        </>
      ) : null}
      {name === 'conversa' ? <path d="M4.5 6.5h15v9.5h-8l-4 3.5v-3.5h-3z" /> : null}
      {name === 'sombras' ? (
        <>
          <path d="M12 3.5 20.5 12 12 20.5 3.5 12z" />
          <path d="M12 8.5 15.5 12 12 15.5 8.5 12z" />
        </>
      ) : null}
      {name === 'caminho' ? (
        <>
          <path d="M5 19c0-5 3-6 7-7s7-2 7-7" />
          <circle cx="5" cy="19" r="1.4" fill="currentColor" stroke="none" />
          <circle cx="19" cy="5" r="1.4" fill="currentColor" stroke="none" />
        </>
      ) : null}
      {name === 'eu' ? (
        <>
          <circle cx="12" cy="8.5" r="3.5" />
          <path d="M5 20c.6-3.8 3.3-5.8 7-5.8s6.4 2 7 5.8" />
        </>
      ) : null}
    </svg>
  );
}

const TABS = [
  { to: '/', label: 'Hoje', icon: 'hoje' },
  { to: '/conversa', label: 'Conversa', icon: 'conversa' },
  { to: '/sombras', label: 'Sombras', icon: 'sombras' },
  { to: '/caminho', label: 'Caminho', icon: 'caminho' },
  { to: '/eu', label: 'Eu', icon: 'eu' },
] as const;

export function Shell() {
  return (
    <div className="casca">
      <Outlet />
      <nav className="abas" aria-label="Secções">
        {/* The app's mark, on wide screens only: the Self, two orbits and one shadow already gold. */}
        <div className="abas-marca" aria-hidden="true">
          <svg viewBox="0 0 40 40" width="30" height="30">
            <circle cx="20" cy="20" r="15" fill="none" stroke="currentColor" strokeWidth="1.2" />
            <circle cx="20" cy="20" r="9.2" fill="none" stroke="currentColor" strokeWidth="0.8" strokeOpacity="0.5" />
            <circle cx="20" cy="20" r="1.7" fill="currentColor" />
            <path d="M30.6 7 33 9.4 30.6 11.8 28.2 9.4Z" fill="currentColor" stroke="var(--noite)" strokeWidth="1.4" paintOrder="stroke" />
          </svg>
          <span>Jung</span>
        </div>
        {TABS.map((t) => (
          <NavLink key={t.to} to={t.to} end={t.to === '/'} className={({ isActive }) => (isActive ? 'aba aba--ativa' : 'aba')}>
            <Icon name={t.icon} />
            <span>{t.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
