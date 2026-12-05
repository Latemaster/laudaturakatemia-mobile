import { useAuth } from '../auth/AuthContext'
import PageContainer from './PageContainer'
import { ChartIcon } from './icons'

// Osaaminen while logged out: progress tracking needs an account.
export default function LoginPrompt() {
  const { login } = useAuth()
  return (
    <PageContainer>
      <div className="mt-6 flex flex-col items-center rounded-3xl bg-surface px-6 py-10 text-center shadow-sm ring-1 ring-ink/5">
        <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-accent/10 text-accent">
          <ChartIcon className="h-7 w-7" />
        </span>
        <h1 className="text-2xl font-bold text-ink">Seuraa osaamistasi</h1>
        <p className="mt-3 max-w-sm text-base leading-relaxed text-ink-dim">
          Kirjautuneena vastauksesi tallentuvat, saat pisteitä ja näet ennusteen arvosanastasi.
        </p>
        <button
          type="button"
          onClick={login}
          className="mt-6 rounded-2xl bg-accent px-6 py-3 font-semibold text-white shadow-md transition-opacity hover:opacity-90"
        >
          Kirjaudu sisään
        </button>
      </div>
    </PageContainer>
  )
}
