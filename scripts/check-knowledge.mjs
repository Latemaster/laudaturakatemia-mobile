// Checks the knowledge scores, the Keskity / Vahva flags, the target ring, the predicted grade and the
// Suositellut mix (docs/plans/knowledge-driven-progress.md) on a few example
// students, and prints what each of them would see.
//
//   npm run check:knowledge
//   npm run check:knowledge -- --drafts   (counts draft rubrics too)
//
// Exits non-zero when a rule is broken.

import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const drafts = process.argv.includes('--drafts')

// The data modules read localStorage and the URL of a browser.
const storage = new Map()
globalThis.window = {
  localStorage: {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, String(value)),
    removeItem: (key) => storage.delete(key),
  },
  location: { search: drafts ? '?drafts' : '' },
  addEventListener() {},
  removeEventListener() {},
  dispatchEvent() {},
}

const server = await createServer({
  root,
  mode: 'production',
  define: { 'import.meta.env.DEV': 'false' },
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true },
  appType: 'custom',
  logLevel: 'error',
})
const load = (name) => server.ssrLoadModule(`/src/data/${name}.ts`)

const failures = []
function check(condition, text) {
  if (!condition) failures.push(text)
  console.log(`  ${condition ? 'ok  ' : 'FAIL'} ${text}`)
}

try {
  const K = await load('knowledge')
  const F = await load('feed')
  const P = await load('coursePoints')
  const G = await load('foundGap')
  const Fl = await load('courseFlags')
  const { predictGrade } = await load('grade')
  const { COURSES } = await load('courses')
  const { getExerciseCards } = await load('cards')
  const { getCourseTargets } = await load('studyPlans')
  const { WEEKLY_POINTS_GOAL, PLAN_WEEKS } = await load('points')

  const prefs = F.DEFAULT_FEED_PREFS
  const TARGETS = ['L', 'E', 'M', 'C', 'B']

  // `right` of `count` quick exercises answered right, in file order.
  function answer(state, code, count, right) {
    return getExerciseCards(code)
      .slice(0, count)
      .reduce((s, card, i) => K.recordAttempt(s, card.id, i < right ? 1 : 0), state)
  }
  function tasksOf(feed) {
    return feed.filter((card) => card.type !== 'lesson')
  }
  function counts(tasks) {
    const result = {}
    for (const card of tasks) result[card.topic.code] = (result[card.topic.code] ?? 0) + 1
    return result
  }
  function earnedFrom(state) {
    return Object.fromEntries(
      Object.entries(state.attempts)
        .filter(([, a]) => a.result > 0)
        .map(([id, a]) => [id, a.result * (a.max ?? 1)]),
    )
  }
  // The prediction's certainty as Osaaminen shows it: from the points the
  // chart draws (earned) and the grades filled in.
  function certaintyOf(state, overall) {
    const points = Object.values(earnedFrom(state)).reduce((sum, p) => sum + p, 0)
    return overall.known ? K.getPredictionCertainty({ points, grades: overall.grades }) : 0
  }
  function maxShareOfTen(tasks, blocks) {
    let max = 0
    for (let b = 0; b < blocks; b++) max = Math.max(max, ...Object.values(counts(tasks.slice(b * 10, b * 10 + 10))))
    return max
  }

  function report(title, state, grades, target = 'M') {
    console.log(`\n${title} (tavoite ${target})`)
    const knowledge = K.computeKnowledge(state, grades)
    const { overall } = knowledge
    const certainty = certaintyOf(state, overall)
    const points = P.getCoursePoints(earnedFrom(state))
    const ring = P.getTargetProgress(target, points)
    const flags = Fl.getCourseFlags(knowledge, target, points)
    const FLAG_LABEL = { focus: 'Keskity', strong: 'Vahva' }
    console.log(
      '  kurssit:',
      COURSES.map(({ code }) => {
        const c = knowledge.courses[code]
        return `${code} ${c.known ? `${c.pct}%${flags[code] ? ` ${FLAG_LABEL[flags[code]]}` : ''}` : 'ei tietoa'}`
      }).join(', '),
    )
    console.log(
      `  ennuste: ${overall.known ? `${predictGrade(overall.pct).letter} (${overall.pct}%)` : '–'}, varmuus ${Math.round(certainty * 100)}%`,
    )
    console.log(`  rengas: ${ring.counted} / ${ring.needed} p (${Math.round(ring.progress * 100)}%)`)
    const feed = F.getRecommendedCards(target, prefs, knowledge, state.attempts, { quick: true, long: false })
    const tasks = tasksOf(feed)
    console.log('  syötteen 10 ensimmäistä:', tasks.slice(0, 10).map((c) => c.topic.code.slice(3)).join(' '))
    return { knowledge, overall, certainty, ring, tasks, flags }
  }

  // --- The three cases ------------------------------------------------------

  {
    let state = K.EMPTY_KNOWLEDGE
    for (const code of ['MAA2', 'MAA3', 'MAA4', 'MAA5']) state = answer(state, code, 12, 11)
    const { knowledge, overall, certainty, ring, tasks, flags } = report('Vahva MAA2–5, tyhjä MAA6–7', state, {})
    check(['MAA2', 'MAA3', 'MAA4', 'MAA5'].every((c) => flags[c] === 'strong'), 'MAA2–5 Vahva')
    check(!knowledge.courses.MAA6.known && flags.MAA6 === null && flags.MAA7 === null, 'MAA6–7 ei tietoa, no flag')
    check(predictGrade(overall.pct).letter === 'B', 'four of ten courses, quick exercises only, predict B, not L')
    check(certainty < K.CERTAINTY_KOHTALAINEN, '44 points: Epävarma')
    check(ring.progress < 1, 'four courses do not close the ring')
    const first = counts(tasks.slice(0, 10))
    check(['MAA6', 'MAA7'].every((c) => first[c] === 3), 'MAA6 and MAA7 lead the feed, three of ten each')
    const review = ['MAA2', 'MAA3', 'MAA4', 'MAA5'].reduce((n, c) => n + (first[c] ?? 0), 0)
    check(review === 2, 'two of ten are review of the strong courses')
  }

  {
    const grades = { MAA2: 10, MAA3: 9, MAA4: 8, MAA5: 7, MAA6: 5, MAA7: 4, MAA9: 6, MAA10: 7, MAA11: 8, MAA12: 5 }
    const { knowledge, overall, certainty, ring, tasks, flags } = report('Vain kurssiarvosanat', K.EMPTY_KNOWLEDGE, grades)
    check(knowledge.courses.MAA2.pct === 90 && knowledge.courses.MAA5.pct === 50 && knowledge.courses.MAA7.pct === 10, 'grades 10, 7, 4 are 90, 50, 10 %')
    check(flags.MAA2 === 'strong' && flags.MAA7 === 'focus', 'grade 10 is Vahva, grade 4 in a plan course is Keskity')
    check(flags.MAA12 === null, 'grade 5 in MAA12, only "jos aikaa" for M, is no Keskity')
    check(certainty === K.GRADES_CERTAINTY && ring.counted === 0, 'grades alone: certainty 20 %, ring empty')
    const first = counts(tasks.slice(0, 10))
    check((first.MAA7 ?? 0) >= 2 && (first.MAA6 ?? 0) >= 2, 'the weakest central courses lead the feed')
    check((first.MAA2 ?? 0) + (first.MAA3 ?? 0) === 2, 'two of ten are review of the strong courses')
  }

  {
    const { overall, certainty, ring, tasks, knowledge } = report('Uusi opiskelija', K.EMPTY_KNOWLEDGE, {})
    check(!overall.known && certainty === 0 && ring.progress === 0, 'no prediction, empty ring')
    const plan = getCourseTargets('M').map((t) => t.code)
    check(F.rankPlanCourses('M', knowledge).join() === plan.join(), 'feed follows the study plan')
    check(tasks.slice(0, 3).map((c) => c.topic.code).join() === plan.slice(0, 3).join(), 'starts with the plan’s first three courses')
  }

  // --- Rules ----------------------------------------------------------------

  console.log('\nMerkit')
  {
    const flag = (grade, code, target, progress = 0) => {
      const course = K.computeKnowledge(K.EMPTY_KNOWLEDGE, { [code]: grade }).courses[code]
      return Fl.getCourseFlag(course, Fl.getFlagRelevance(target).get(code) ?? 0, progress, target)
    }
    check(flag(5, 'MAA4', 'B') === 'focus', 'B: grade 5 in MAA4 is Keskity')
    check(flag(6, 'MAA4', 'B') === null, 'B: grade 6 in MAA4 has no flag')
    check(flag(5, 'MAA9', 'B') === null, 'B: grade 5 in MAA9, not in the plan, has no flag')
    check(flag(5, 'MAA12', 'M') === null, 'M: grade 5 in MAA12, only "jos aikaa", has no flag')
    check(flag(5, 'MAA12', 'L') === 'focus', 'L: grade 5 in MAA12 is Keskity')
    check(flag(7, 'MAA2', 'B') === 'strong', 'B: grade 7 in MAA2 is Vahva')
    check(flag(7, 'MAA2', 'M') === 'focus', 'M: grade 7 in MAA2 is Keskity')
    check(flag(8, 'MAA2', 'M') === null, 'M: grade 8 in MAA2 has no flag')
    check(flag(9, 'MAA2', 'M') === 'strong', 'M: grade 9 in MAA2 is Vahva')
    check(flag(10, 'MAA2', 'L') === 'strong', 'L: grade 10 is Vahva')
    check(flag(9, 'MAA2', 'L') === null, 'L: grade 9 has no flag')
    check(flag(5, 'MAA4', 'B', 100) === null, 'B: grade 5 in MAA4 with the course done is no longer Keskity')
    check(flag(8, 'MAA2', 'M', 100) === 'strong', 'M: grade 8 and the course done is Vahva')
  }

  console.log('\nEnnuste')
  {
    const CG = await load('courseGrades')
    const letter = (avg) => predictGrade(CG.courseAverageToPct(avg)).letter
    check(letter(8) === 'C' && letter(8.5) === 'M', 'average 8 predicts C, 8.5 M')
    check(letter(9.3) === 'E' && letter(10) === 'L', 'average 9.3 predicts E; L needs about 10')
    check(letter(7) === 'B' && letter(6) === 'A', 'average 7 predicts B, 6 A')
    const all = (g) => Object.fromEntries(COURSES.map(({ code }) => [code, g]))
    const before = K.computeKnowledge(K.EMPTY_KNOWLEDGE, all(8)).overall
    let state = K.EMPTY_KNOWLEDGE
    for (const { code } of COURSES) state = answer(state, code, 6, 4)
    const after = K.computeKnowledge(state, all(8)).overall
    check(after.pct >= before.pct, `grades 8, then 4/6 quick right per course: prediction does not drop (${before.pct} → ${after.pct} %)`)
    const afterCertainty = certaintyOf(state, after)
    check(afterCertainty < K.CERTAINTY_KOHTALAINEN, `60 quick exercises are still Epävarma (${Math.round(afterCertainty * 100)} %)`)
    check(Object.values(earnedFrom(state)).reduce((a, b) => a + b, 0) === 40, 'only right answers add points: 40 of 60')
    const cert = (points, grades = 10) => K.getPredictionCertainty({ points, grades })
    const pct = (value) => `${Math.round(value * 100)} %`
    check(cert(0) === 0.2, `all ten grades alone: 20 % (${pct(cert(0))})`)
    check(cert(149) < K.CERTAINTY_KOHTALAINEN, `149 points: Epävarma (${pct(cert(149))})`)
    check(cert(150) >= K.CERTAINTY_KOHTALAINEN, `150 points: Kohtalainen (${pct(cert(150))})`)
    check(cert(274) < K.CERTAINTY_VARMA, `274 points: not yet Varma (${pct(cert(274))})`)
    check(cert(275) >= K.CERTAINTY_VARMA, `275 points: Varma (${pct(cert(275))})`)
    check(cert(1000) === 1 && cert(1000, 0) === 0.8, 'full points and all grades: 100 %; no grades: 80 %')
  }

  console.log('\nKaava')
  {
    const one = K.computeKnowledge(answer(K.EMPTY_KNOWLEDGE, 'MAA7', 1, 1), {}).courses.MAA7
    check(one.pct === 100, 'one right answer, no grade: 100 %')
    const graded = K.computeKnowledge(answer(K.EMPTY_KNOWLEDGE, 'MAA7', 2, 0), { MAA7: 7 }).courses.MAA7
    check(graded.pct === 25 && graded.certainty === 0.5, 'grade 7 and two wrong: (2 x 50 % + 0) / 4 = 25 %, certainty 50 %')
    const task = K.recordAttempt(K.EMPTY_KNOWLEDGE, 'maa2-task-OSAI_T1', 3, 4)
    check(K.computeKnowledge(task, {}).courses.MAA2.pct === 75, 'open task 3/4 p: 75 %')
    const again = K.recordAttempt(task, 'maa2-task-OSAI_T1', 4, 4)
    check(again === task, 'a second attempt at the same card is ignored')
  }

  console.log('\nTavoiterengas')
  for (const target of TARGETS) {
    const quotas = P.getCourseQuotas(target)
    const total = [...quotas.values()].reduce((a, b) => a + b, 0)
    const offered = [...quotas.keys()].reduce((sum, code) => sum + P.getOfferedPoints(code), 0)
    const goal = WEEKLY_POINTS_GOAL[target] * PLAN_WEEKS
    console.log(`       ${target}: ${[...quotas].map(([c, q]) => `${c} ${Math.round(q)}`).join(', ')}`)
    check(Math.abs(total - Math.min(goal, offered)) < 1e-6, `${target}: quotas add up to ${Math.round(total)} p (tavoite ${goal}, tarjolla ${offered})`)
    const all = Object.fromEntries(COURSES.map(({ code }) => [code, P.getOfferedPoints(code)]))
    check(P.getTargetProgress(target, all).progress === 1, `${target}: doing everything closes the ring`)
    const widest = Math.max(
      ...COURSES.map(({ code }) => P.getTargetProgress(target, { ...Object.fromEntries(COURSES.map((c) => [c.code, 0])), [code]: 10000 }).progress),
    )
    check(widest < 0.5, `${target}: one course alone fills at most ${Math.round(widest * 100)} %`)
  }

  console.log('\nSyöte')
  {
    // Every pool in use: weak, strong and unknown courses.
    let state = K.EMPTY_KNOWLEDGE
    for (const code of ['MAA2', 'MAA3']) state = answer(state, code, 6, 6)
    for (const code of ['MAA4', 'MAA5', 'MAA6', 'MAA7']) state = answer(state, code, 4, 1)
    const knowledge = K.computeKnowledge(state, {})
    const tasks = tasksOf(F.getRecommendedCards('M', prefs, knowledge, state.attempts, { quick: true, long: true }))
    const first = counts(tasks.slice(0, 20))
    const sum = (codes) => codes.reduce((n, c) => n + (first[c] ?? 0), 0)
    check(
      sum(['MAA4', 'MAA5', 'MAA6', 'MAA7']) === 14 && sum(['MAA2', 'MAA3']) === 4 && sum(['MAA9', 'MAA10', 'MAA11', 'MAA12']) === 2,
      'mix of the first twenty is 14 / 4 / 2',
    )
    check(maxShareOfTen(tasks, 5) <= F.COURSE_CAP, 'no course has more than three of ten')

    const own = { ...prefs, courses: ['MAA12', 'MAA2'] }
    const ownTasks = tasksOf(F.getRecommendedCards('M', own, knowledge, {}, { quick: true, long: false }, 'MAA7'))
    check(ownTasks[0].topic.code === 'MAA12' && ownTasks.every((c) => ['MAA12', 'MAA2'].includes(c.topic.code)), 'own course order wins')
    check(F.rankPlanCourses('M', knowledge, 'MAA3')[0] === 'MAA3', 'a found gap leads the ranking')
    const ranked = F.rankPlanCourses('M', knowledge)
    check(
      ranked.slice(0, 4).sort().join() === 'MAA4,MAA5,MAA6,MAA7' && ranked.slice(8).sort().join() === 'MAA2,MAA3',
      'the list runs weak, unknown, strong',
    )

    const done = tasks.findIndex((c) => state.attempts[c.id])
    check(tasks.slice(done).every((c) => state.attempts[c.id]), 'answered cards come last')
    check(new Set(tasks.map((c) => c.id)).size === tasks.length, 'every card comes once')
  }

  console.log('\nLöytynyt aukko')
  {
    const grades = { MAA6: 7 }
    const s1 = answer(K.EMPTY_KNOWLEDGE, 'MAA6', 1, 0)
    const k0 = K.computeKnowledge(K.EMPTY_KNOWLEDGE, grades)
    const k1 = K.computeKnowledge(s1, grades)
    const gap = G.updateFoundGap(null, 'MAA6', k0, k1)
    check(gap?.code === 'MAA6' && gap.pct === 50, 'a wrong answer that lowers the prediction is a gap')
    const [, second, third] = getExerciseCards('MAA6')
    const s2 = K.recordAttempt(s1, second.id, 1)
    const k2 = K.computeKnowledge(s2, grades)
    check(G.updateFoundGap(gap, 'MAA6', k1, k2) === null, 'back at 50 % closes it')
    const s3 = K.recordAttempt(s1, third.id, 0)
    check(G.updateFoundGap(gap, 'MAA6', k1, K.computeKnowledge(s3, grades)).pct === 50, 'a second drop keeps the first level to climb to')
  }

  console.log('\nVanhat tallenteet')
  {
    storage.set(
      'laudatur.knowledge',
      JSON.stringify({
        version: 1,
        polls: { 'maa2-polynomit': 2 },
        attempts: { 'maa2-exercise-1': { result: 1, at: 1 }, 'maa2-exercise-2': { result: 0, at: 2 }, broken: { result: 'x' } },
      }),
    )
    const old = K.loadKnowledge()
    check(Object.keys(old.attempts).length === 2 && K.computeKnowledge(old, {}).courses.MAA2.pct === 50, 'old attempts load, broken ones are dropped')
    const saved = JSON.parse(storage.get('laudatur.knowledge'))
    check(saved.version === 1 && saved.attempts['maa2-exercise-1'].result === 1, 'storage version and format unchanged')
    storage.set('laudatur.feedPrefs', JSON.stringify({ difficulty: 'skipEasy', courses: ['MAA4', 'XX'] }))
    const loaded = F.loadFeedPrefs()
    check(loaded.courses.join() === 'MAA4' && loaded.difficulties.join() === 'mid,hard', 'old feed settings load')
  }
} finally {
  await server.close()
}

console.log(failures.length === 0 ? '\nKaikki kunnossa.' : `\n${failures.length} virhettä:\n- ${failures.join('\n- ')}`)
process.exit(failures.length === 0 ? 0 : 1)
