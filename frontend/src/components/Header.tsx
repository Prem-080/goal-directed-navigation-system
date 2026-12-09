import { Link, useLocation } from 'react-router-dom'

export function Header() {
  const location = useLocation()
  const isActive = (path: string) => location.pathname === path

  return (
    <header className="sticky top-0 z-50 border-b border-neutral-200 bg-white/95 text-neutral-900 backdrop-blur">
      <div className="max-w-page mx-auto px-6 h-14 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2 text-sm font-semibold text-neutral-900">
          <svg className="h-5 w-5 text-primary-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          Super Ctrl + F
        </Link>
        <NavLink to="/pdfs" active={isActive("/pdfs")}>Search multiple PDFs</NavLink>

      </div>
    </header>
  )
}

function NavLink({ to, active, children }: { to: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      to={to}
      className={`px-3 py-1.5 text-sm font-medium rounded-xl transition-colors duration-150 ${
        active
          ? 'bg-neutral-100 text-neutral-900'
          : 'text-neutral-500 hover:text-neutral-900 hover:bg-neutral-50'
      }`}
    >
      {children}
    </Link>
  )
}
