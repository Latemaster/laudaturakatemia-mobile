import { COURSES } from '../data/courses'
import { getCoursePoints, getCourseProgressPct } from '../data/coursePoints'
import { getCourseFlags } from '../data/courseFlags'
import type { Knowledge } from '../data/knowledge'
import type { TargetGrade } from '../data/studyPlans'
import { usePointsEarned } from '../data/points'
import type { TopicCode } from '../types'
import CourseProgressBar from './CourseProgressBar'
import { useTracking } from '../auth/AuthContext'
import InfoToggle from './InfoToggle'
import CourseFlagBadge, { CourseFlagLegend, flagBorder } from './CourseFlagBadge'
import PageContainer from './PageContainer'

interface CourseListProps {
  onSelect: (code: TopicCode) => void
  knowledge: Knowledge
  targetGrade: TargetGrade
}

export default function CourseList({ onSelect, knowledge, targetGrade }: CourseListProps) {
  const points = getCoursePoints(usePointsEarned())
  const tracking = useTracking()
  const flags = tracking ? getCourseFlags(knowledge, targetGrade, points) : null
  return (
    <PageContainer wide>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold text-ink">Kurssit</h1>
        {tracking && (
          <InfoToggle label="Mitä merkit tarkoittavat">
            <CourseFlagLegend />
          </InfoToggle>
        )}
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {COURSES.map((course, index) => {
          const pct = getCourseProgressPct(course.code, points)
          return (
            <button
              key={course.code}
              type="button"
              onClick={() => onSelect(course.code)}
              data-onboarding={index === 0 ? 'course-first' : undefined}
              className={`relative flex flex-col gap-2 rounded-2xl bg-surface p-4 text-left shadow-sm transition-colors active:bg-surface-2 ${flagBorder(flags?.[course.code] ?? null)}`}
            >
              <span className="text-base font-semibold text-ink">
                {course.code} · <span className="font-medium">{course.name}</span>
              </span>
              <p className="text-sm leading-relaxed text-ink-dim">{course.description}</p>
              <CourseFlagBadge flag={flags?.[course.code] ?? null} />
              {tracking && (
                <span className="flex w-full">
                  <CourseProgressBar pct={pct} />
                </span>
              )}
            </button>
          )
        })}
      </div>
    </PageContainer>
  )
}
