import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import type { ExerciseCard } from '../types'
import { CheckIcon } from './icons'

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F']

// A quick exercise while logged out: nothing to answer or score, just the
// choices to think over and "Näytä vastaus", which marks the right one (or
// gives the number) with the explanation.
export default function QuickReveal({ card }: { card: ExerciseCard }) {
  const [shown, setShown] = useState(false)
  const unit = card.kind === 'numeric' && card.unit ? ` ${card.unit}` : ''

  return (
    <>
      {card.kind === 'choice' && (
        <ul className="mb-4 flex flex-col gap-3">
          {card.options.map((option, index) => {
            const right = shown && option.correct
            return (
              <li
                key={option.id}
                className={`flex items-center gap-3 rounded-2xl border px-4 py-3 transition-colors ${
                  right ? 'border-good bg-good/10' : shown ? 'border-ink/10 bg-surface opacity-50' : 'border-ink/15 bg-surface'
                }`}
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-sm font-semibold ${
                    right ? 'border-good bg-good text-white' : 'border-ink/25 text-ink-dim'
                  }`}
                >
                  {right ? <CheckIcon className="h-4 w-4" /> : (LETTERS[index] ?? index + 1)}
                </span>
                <span className={`font-mono text-base ${right ? 'text-good' : 'text-ink'}`}>{option.text}</span>
              </li>
            )
          })}
        </ul>
      )}

      <button
        type="button"
        onClick={() => setShown((v) => !v)}
        aria-expanded={shown}
        className={`w-full rounded-2xl px-4 py-3 text-center font-semibold transition-colors ${
          shown ? 'bg-surface text-accent ring-1 ring-ink/10 hover:bg-surface-2' : 'bg-accent text-white shadow-md hover:opacity-90'
        }`}
      >
        {shown ? 'Piilota vastaus' : 'Näytä vastaus'}
      </button>

      <AnimatePresence>
        {shown && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="mt-4 rounded-2xl bg-surface-2 p-4 ring-1 ring-ink/5"
          >
            {card.kind === 'numeric' && (
              <p className="mb-1 text-sm font-semibold text-good">
                Oikea vastaus: {card.answer}
                {unit}
              </p>
            )}
            <p className="text-sm leading-relaxed text-ink-dim">{card.explanation}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
