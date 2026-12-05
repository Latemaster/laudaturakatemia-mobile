import { COURSES } from './courses'
import { FINNISH_GRADES, GRADE_BANDS, predictGrade, type FinnishGrade } from './grade'
import type { TopicCode } from '../types'

// Finnish lukio course grades run 4 (hylätty) .. 10 (erinomainen).
export type CourseGrade = 4 | 5 | 6 | 7 | 8 | 9 | 10

export const COURSE_GRADES: CourseGrade[] = [4, 5, 6, 7, 8, 9, 10]

// Grades the student has reported per course. Courses not yet filled in are
// simply absent.
export type CourseGrades = Partial<Record<TopicCode, CourseGrade>>

// "8,5" / "9,0": always one decimal so the figure reads the same whatever
// the grades happen to average to.
export function formatAverage(average: number): string {
  return average.toLocaleString('fi-FI', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
}

export interface EarlyIndication {
  // How many of the app's courses have a grade filled in.
  filled: number
  total: number
  // Mean of the filled-in grades, one decimal; null when nothing is filled.
  average: number | null
  // The mean expressed on the same 0-100 exam-points scale the Osaaminen
  // prediction uses, so the two can be compared directly.
  pct: number
  grade: FinnishGrade
}

// ---------------------------------------------------------------------------
// Course grade -> exam percentage, for the predicted grade
// ---------------------------------------------------------------------------
//
// A course grade is not a share of the exam: an 8 is not 80 %. Instead the
// grade is placed on the curve of pitkä matematiikka students' course grades,
// and that rank is read against the yo grades, which the board hands out in
// fixed shares (YO_GRADE_SHARES). The rank is taken a little lower than the
// grade says (CAUTION), so answering tasks tends to raise the prediction
// rather than drop it: a 9.3 average predicts E, only about 10 predicts L.

// Assumed spread of course grades among pitkä matematiikka students.
export const COURSE_GRADE_MEAN = 7.5
export const COURSE_GRADE_SD = 1.2
// How many standard deviations lower than its grade a student is placed.
export const CAUTION = 0.4

// Share of candidates per yo grade, best first (L E M C B A I).
export const YO_GRADE_SHARES: Record<string, number> = {
  L: 0.05,
  E: 0.15,
  M: 0.2,
  C: 0.24,
  B: 0.2,
  A: 0.11,
  I: 0.05,
}

// Standard normal cumulative distribution (Abramowitz-Stegun 7.1.26).
function normalCdf(z: number): number {
  const x = Math.abs(z) / Math.SQRT2
  const t = 1 / (1 + 0.3275911 * x)
  const erf = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x)
  return z >= 0 ? 0.5 * (1 + erf) : 0.5 * (1 - erf)
}

// 0..1 on the exam-points scale of GRADE_BANDS: find the yo grade whose
// share the student's rank falls in, and interpolate inside that grade's
// point band (L's runs up to the full 100 %).
export function courseGradeToExamShare(grade: number): number {
  const z = (Math.min(10, Math.max(4, grade)) - COURSE_GRADE_MEAN) / COURSE_GRADE_SD - CAUTION
  const above = 1 - normalCdf(z) // share of students placed above
  let top = 0
  let upperPct = 100
  for (const band of GRADE_BANDS) {
    const share = YO_GRADE_SHARES[band.grade.letter] ?? 0
    const bottom = top + share
    if (above <= bottom || band.min === 0) {
      const within = share > 0 ? Math.min(1, Math.max(0, (bottom - above) / share)) : 0
      return (band.min + within * (upperPct - band.min)) / 100
    }
    top = bottom
    upperPct = band.min
  }
  return 0
}

// The same as a whole percentage, for a course-grade average.
export function courseAverageToPct(average: number): number {
  return Math.round(courseGradeToExamShare(average) * 100)
}

// Which yo grade a single course grade alone would predict (Esitiedot's
// "≈ E"), on the same cautious mapping.
export const COURSE_GRADE_LETTER = Object.fromEntries(
  COURSE_GRADES.map((grade) => [grade, predictGrade(courseAverageToPct(grade)).letter]),
) as Record<CourseGrade, string>

export function getEarlyIndication(grades: CourseGrades): EarlyIndication {
  const values = COURSES.map((course) => grades[course.code]).filter(
    (grade): grade is CourseGrade => grade !== undefined,
  )
  const total = COURSES.length
  if (values.length === 0) {
    return { filled: 0, total, average: null, pct: 0, grade: FINNISH_GRADES[FINNISH_GRADES.length - 1] }
  }
  const mean = values.reduce((sum, grade) => sum + grade, 0) / values.length
  const average = Math.round(mean * 10) / 10
  const pct = courseAverageToPct(mean)
  return { filled: values.length, total, average, pct, grade: predictGrade(pct) }
}

const STORAGE_KEY = 'laudatur.courseGrades'

function isCourseGrade(value: unknown): value is CourseGrade {
  return typeof value === 'number' && (COURSE_GRADES as number[]).includes(value)
}

export function loadCourseGrades(): CourseGrades {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY)
    if (!stored) return {}
    const parsed: unknown = JSON.parse(stored)
    if (typeof parsed !== 'object' || parsed === null) return {}
    const result: CourseGrades = {}
    for (const course of COURSES) {
      const value = (parsed as Record<string, unknown>)[course.code]
      if (isCourseGrade(value)) result[course.code] = value
    }
    return result
  } catch {
    return {}
  }
}

export function saveCourseGrades(grades: CourseGrades): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(grades))
  } catch {
    // Storage can be unavailable (private mode, blocked site data); the
    // in-memory state still works for the session.
  }
}
