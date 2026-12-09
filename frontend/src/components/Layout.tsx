import { Header } from './Header'

import { Outlet } from 'react-router-dom'

export function Layout() {
  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      <main className="flex-1 max-w-page mx-auto w-full px-6 py-8">
        <Outlet />
      </main>
    </div>
  )
}
