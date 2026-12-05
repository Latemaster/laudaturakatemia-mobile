import { COURSES } from './courses'
import { getCourseProgressPct, type CoursePoints } from './coursePoints'
import type { CourseKnowledge, Knowledge } from './knowledge'
import { STUDY_PLANS, getCourseRelevance, isAppCourse, type TargetGrade } from './studyPlans'
import type { TopicCode } from '../types'

// The flag on a course's box: Keskity (red) when the course matters for the
// target grade and the student isn't there yet, Vahva (green) when they
// clearly are. Everything else carries no flag.
//
// Three things decide it:
//   1. how central the course is to the target grade's study plan
//      (getCourseRelevance: 1 for the first tier, less for later ones,
//      0 outside the plan or only in an optional tier),
//   2. what the student knows of it: the knowledge score, which starts from
//      the course grade and moves with their answers,
//   3. how far they have got in it: the share of the course's points
//      collected, which nudges readiness up.
export type CourseFlag = 'focus' | 'strong' | null

// The readiness a course should have for each target. A higher goal asks
// more of every course.
export const FLAG_REQUIRED: Record<TargetGrade, number> = {
  B: 0.4,
  C: 0.5,
  M: 0.6,
  E: 0.7,
  L: 0.8,
}

// Full progress adds this much to readiness.
export const PROGRESS_BONUS = 0.15
// Vahva: this far above what the target asks, but never above STRONG_MAX,
// so a 10 (90 %) counts as strong even for L.
export const STRONG_MARGIN = 0.1
export const STRONG_MAX = 0.85
// Keskity: the shortfall, weighed by how central the course is (half for a
// course at the very end of the plan, full for the first tier), at least
// this much.
export const FOCUS_GAP = 0.08

export function getReadiness(course: Pick<CourseKnowledge, 'score'>, progressPct: number): number {
  return Math.min(1, course.score + (PROGRESS_BONUS * progressPct) / 100)
}

export function getCourseFlag(
  course: Pick<CourseKnowledge, 'score' | 'known'>,
  relevance: number,
  progressPct: number,
  target: TargetGrade,
): CourseFlag {
  if (!course.known) return null
  const readiness = getReadiness(course, progressPct)
  const required = FLAG_REQUIRED[target]
  // Compared in whole percentages, so a grade lands on a threshold exactly.
  const pct = (value: number) => Math.round(value * 100)
  if (pct(readiness) >= pct(Math.min(required + STRONG_MARGIN, STRONG_MAX))) return 'strong'
  if (relevance > 0 && (required - readiness) * (0.5 + 0.5 * relevance) >= FOCUS_GAP) return 'focus'
  return null
}

// How central each course is for the flags: its plan relevance, or 0 when
// the plan has it only in an optional tier ("jos aikaa").
export function getFlagRelevance(target: TargetGrade): Map<TopicCode, number> {
  const core = new Set<TopicCode>()
  for (const tier of STUDY_PLANS[target].tiers) {
    if (tier.optional) continue
    for (const { code } of tier.courses) if (isAppCourse(code)) core.add(code)
  }
  return new Map([...getCourseRelevance(target)].filter(([code]) => core.has(code)))
}

export function getCourseFlags(
  knowledge: Knowledge,
  target: TargetGrade,
  points: CoursePoints,
): Record<TopicCode, CourseFlag> {
  const relevance = getFlagRelevance(target)
  const flags = {} as Record<TopicCode, CourseFlag>
  for (const { code } of COURSES) {
    flags[code] = getCourseFlag(knowledge.courses[code], relevance.get(code) ?? 0, getCourseProgressPct(code, points), target)
  }
  return flags
}
