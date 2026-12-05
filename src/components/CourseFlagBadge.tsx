import type { CourseFlag } from '../data/courseFlags'

const BADGE = 'whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold leading-4'

const FLAGS: Record<Exclude<CourseFlag, null>, { label: string; border: string; badge: string }> = {
  focus: { label: 'Keskity', border: 'border-2 border-bad', badge: 'bg-bad text-white' },
  strong: { label: 'Vahva', border: 'border-2 border-good', badge: 'bg-good text-white' },
}

// The edge of a course's box: red for Keskity, green for Vahva, plain
// otherwise. The box is `relative` and holds the course's CourseFlagBadge.
export function flagBorder(flag: CourseFlag): string {
  return flag ? FLAGS[flag].border : 'border-2 border-ink/10'
}

// The flag on the top right corner of the course's box; nothing when the
// course has none.
export default function CourseFlagBadge({ flag }: { flag: CourseFlag }) {
  if (!flag) return null
  const { label, badge } = FLAGS[flag]
  return <span className={`pointer-events-none absolute -top-3 right-3 shadow-sm ${BADGE} ${badge}`}>{label}</span>
}

// What the flags mean, for info panels.
export function CourseFlagLegend() {
  return (
    <>
      <ul className="mb-2 flex flex-col gap-2">
        <li className="flex items-start gap-2">
          <span className={`shrink-0 ${BADGE} ${FLAGS.focus.badge}`}>Keskity</span>
          <span>Kurssi on tavoitteellesi tärkeä, eikä osaamisesi riitä siihen vielä.</span>
        </li>
        <li className="flex items-start gap-2">
          <span className={`shrink-0 ${BADGE} ${FLAGS.strong.badge}`}>Vahva</span>
          <span>Osaat kurssin tavoitteesi kannalta hyvin.</span>
        </li>
      </ul>
      <p className="mb-2">
        Merkki riippuu tavoitearvosanastasi, kurssiarvosanastasi ja vastauksistasi sekä siitä, kuinka paljon kurssin
        pisteistä olet jo kerännyt. Mitä korkeampi tavoite, sitä enemmän kursseilta vaaditaan. Kurssi, joka ei kuulu
        tavoitteesi suunnitelmaan, ei saa Keskity-merkkiä.
      </p>
      <p>
        <span className="font-semibold text-ink">Palkki ja prosentti</span> kertovat, kuinka suuren osan kurssin
        pisteistä olet kerännyt.
      </p>
    </>
  )
}
