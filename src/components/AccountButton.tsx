import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useAuth } from '../auth/AuthContext'
import { UserIcon } from './icons'

interface AccountButtonProps {
  // Laptops: on the blue top bar.
  laptop?: boolean
}

// The top bar's right corner: "Kirjaudu" when logged out; the profile's
// initial when logged in, opening a menu with "Kirjaudu ulos".
export default function AccountButton({ laptop = false }: AccountButtonProps) {
  const { user, login, logout } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!menuOpen) return
    const close = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setMenuOpen(false)
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [menuOpen])

  if (!user && !laptop) {
    // Phones: the menu pill leaves room only for an icon.
    return (
      <button
        type="button"
        onClick={login}
        aria-label="Kirjaudu sisään"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface/90 text-accent shadow-md ring-1 ring-ink/5 backdrop-blur"
      >
        <UserIcon className="h-[18px] w-[18px]" />
      </button>
    )
  }

  if (!user) {
    return (
      <button
        type="button"
        onClick={login}
        className="shrink-0 rounded-full bg-white px-4 py-2 text-sm font-semibold text-accent shadow-sm transition-colors hover:bg-white/90"
      >
        Kirjaudu
      </button>
    )
  }

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setMenuOpen((open) => !open)}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        aria-label={`Profiili: ${user.name}`}
        className={`flex items-center justify-center rounded-full text-sm font-bold ${
          laptop ? 'h-10 w-10 bg-white text-accent shadow-sm ring-2 ring-white/40' : 'h-8 w-8 bg-accent text-white shadow-md'
        }`}
      >
        {user.name.charAt(0)}
      </button>
      <AnimatePresence>
        {menuOpen && (
          <motion.div
            role="menu"
            initial={{ opacity: 0, y: -6, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.15 }}
            className="absolute right-0 top-full z-50 mt-2 w-48 overflow-hidden rounded-2xl bg-surface text-left shadow-lg ring-1 ring-ink/10"
          >
            <div className="border-b border-ink/10 px-4 py-3">
              <p className="text-sm font-semibold text-ink">{user.name}</p>
              <p className="text-xs text-ink-dim">Kirjautunut</p>
            </div>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false)
                logout()
              }}
              className="w-full px-4 py-3 text-left text-sm font-semibold text-bad transition-colors hover:bg-surface-2"
            >
              Kirjaudu ulos
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
