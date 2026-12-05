import { useMemo, useRef, useState, type CSSProperties } from 'react'
import Feed from './components/Feed'
import TopMenu from './components/TopMenu'
import CourseList from './components/CourseList'
import Osaaminen from './components/Osaaminen'
import FeedInfo from './components/FeedInfo'
import PointsMeter from './components/PointsMeter'
import FeedIntroCard from './components/FeedIntroCard'
import EvaluationList from './components/EvaluationList'
import { cards, getConceptCards, getExerciseCards, groupExercisesByConcept } from './data/cards'
import { loadTargetGrade, type TargetGrade } from './data/studyPlans'
import { getCardCourse } from './data/coursePoints'
import { getFeedCourses, getRecommendedCards, loadFeedPrefs, getFeedKinds, saveFeedPrefs, type FeedPrefs } from './data/feed'
import { loadCourseGrades, saveCourseGrades, type CourseGrade, type CourseGrades } from './data/courseGrades'
import { loadFoundGap, saveFoundGap, updateFoundGap, type FoundGap } from './data/foundGap'
import { computeKnowledge, loadKnowledge, recordAttempt, saveKnowledge, type KnowledgeState } from './data/knowledge'
import type { Card, TopicCode } from './types'
import { LayoutContext, useIsDesktopViewport } from './layout/LayoutContext'
import DesktopTopBar from './layout/DesktopTopBar'
import DesktopSidebar from './layout/DesktopSidebar'
import { hasSidebar, isMenuSection, type AppSection, type CourseView, type EtusivuPage } from './layout/sections'
import { COURSES } from './data/courses'
import CourseGoalsView from './components/course/CourseGoalsView'
import CourseSummaryView from './components/course/CourseSummaryView'
import CourseTasksView from './components/course/CourseTasksView'
import EsittelyPage from './pages/EsittelyPage'
import TuePage from './pages/TuePage'
import MahdollistajatPage from './pages/MahdollistajatPage'
import SectionOnboarding from './components/SectionOnboarding'
import AccountButton from './components/AccountButton'
import LoginPrompt from './components/LoginPrompt'
import { useTracking } from './auth/AuthContext'
import CoachMark from './components/CoachMark'
import {
  getTourSteps,
  isOnboardingSection,
  loadOnboardingSeen,
  saveOnboardingSeen,
  type OnboardingSection,
  type OnboardingSeen,
} from './data/onboarding'

function App() {
  const isDesktop = useIsDesktopViewport()
  // Logged out, the app is an exercise bank: no points, answers or Osaaminen.
  const tracking = useTracking()
  // Laptops open on the site's front page; phones go straight to the feed.
  const [requestedSection, setSection] = useState<AppSection>(() => (isDesktop ? 'etusivu' : 'suositellut'))
  // Etusivu and Mahdollistajat only exist in the laptop layout; if the
  // window shrinks to phone size on one of them, show the feed instead.
  const section: AppSection = isDesktop || isMenuSection(requestedSection) ? requestedSection : 'suositellut'
  const [etusivuPage, setEtusivuPage] = useState<EtusivuPage>('esittely')
  const [selectedCourse, setSelectedCourse] = useState<TopicCode | null>(null)
  // Laptop Kurssit: which of the course's pages is open. The laptop layout
  // always has a course open, the first one until the student picks one.
  const [courseView, setCourseView] = useState<CourseView>('tavoitteet')
  const desktopCourse = selectedCourse ?? COURSES[0].code
  // Set from the Osaaminen page; drives the Suositellut feed and what
  // Osaaminen tracks. Persisted by the component that changes it.
  const [targetGrade, setTargetGrade] = useState<TargetGrade>(loadTargetGrade)
  // Lukio course grades (4-10) the student reports on the Osaaminen page
  // as an early indication of their level. Kept here rather than in the
  // page so a later knowledge check elsewhere can reflect against them.
  const [courseGrades, setCourseGrades] = useState<CourseGrades>(loadCourseGrades)
  // Knowledge evidence (data/knowledge.ts): first attempts at cards. With
  // the course grades it gives the knowledge levels, the predicted grade
  // and the feed's order.
  const [knowledgeState, setKnowledgeState] = useState<KnowledgeState>(loadKnowledge)
  const knowledge = useMemo(() => computeKnowledge(knowledgeState, courseGrades), [knowledgeState, courseGrades])
  // Where the prediction last found a gap; that course leads the feed.
  const [foundGap, setFoundGap] = useState<FoundGap | null>(loadFoundGap)
  // Suositellut's own settings (difficulty, course list), edited from the
  // feed's settings sheet.
  const [feedPrefs, setFeedPrefs] = useState<FeedPrefs>(loadFeedPrefs)
  // Read when the feed is built, but not a dependency of it: answering a
  // card must not reshuffle the feed under the student's thumb. Answered
  // cards move to the back the next time the feed is opened or re-tuned.
  const feedInputs = useRef({ knowledgeState, foundGap })
  feedInputs.current = { knowledgeState, foundGap }
  // Which main sections have had their first-visit introduction.
  const [onboardingSeen, setOnboardingSeen] = useState<OnboardingSeen>(loadOnboardingSeen)
  const onboarding: OnboardingSection | null =
    isOnboardingSection(section) && !onboardingSeen[section] ? section : null

  // The guided tour that follows a section's intro: which step is on.
  const [tour, setTour] = useState<{ section: OnboardingSection; step: number } | null>(null)
  const tourSteps = tour && tour.section === section ? getTourSteps(tour.section, isDesktop) : []
  const tourStep = tour ? tourSteps[tour.step] : undefined

  function markOnboardingSeen(done: OnboardingSection) {
    setOnboardingSeen((prev) => {
      if (prev[done]) return prev
      const next = { ...prev, [done]: true as const }
      saveOnboardingSeen(next)
      return next
    })
  }

  function handleFeedPrefsChange(next: FeedPrefs) {
    setFeedPrefs(next)
    saveFeedPrefs(next)
  }

  function handleScored(cardId: string, scored: number, max: number) {
    // Logged out, nothing is recorded.
    if (!tracking) return
    const next = recordAttempt(knowledgeState, cardId, scored, max)
    if (next === knowledgeState) return
    setKnowledgeState(next)
    saveKnowledge(next)
    const course = getCardCourse(cardId)
    if (!course) return
    const gap = updateFoundGap(foundGap, course, knowledge, computeKnowledge(next, courseGrades))
    if (gap === foundGap) return
    setFoundGap(gap)
    saveFoundGap(gap)
  }

  function handleCourseGradeChange(code: TopicCode, grade: CourseGrade | undefined) {
    setCourseGrades((prev) => {
      const next = { ...prev }
      if (grade === undefined) delete next[code]
      else next[code] = grade
      saveCourseGrades(next)
      return next
    })
  }

  function handleSelectSection(next: AppSection) {
    // Leaving a section ends its tour.
    if (next !== section) setTour(null)
    if (next === 'kurssit' && section === 'kurssit') {
      if (isDesktop) return
      setSelectedCourse(null)
      return
    }
    setSection(next)
    if (next !== 'kurssit' && !isDesktop) setSelectedCourse(null)
  }

  const onSuositellut = section === 'suositellut'
  const { quick: quickTasks, long: longTasks } = getFeedKinds(feedPrefs, isDesktop)
  const recommendedCards = useMemo(
    () =>
      onSuositellut
        ? getRecommendedCards(
            targetGrade,
            feedPrefs,
            // New course grades re-tune the feed; new answers don't.
            computeKnowledge(feedInputs.current.knowledgeState, courseGrades),
            feedInputs.current.knowledgeState.attempts,
            { quick: quickTasks, long: longTasks },
            feedInputs.current.foundGap?.code ?? null,
          )
        : [],
    [targetGrade, feedPrefs, onSuositellut, quickTasks, longTasks, courseGrades],
  )

  const feedCards = useMemo(() => {
    if (section === 'kurssit' && selectedCourse) {
      const courseCards = cards.filter((card) => card.topic.code === selectedCourse)
      const concepts = getConceptCards(selectedCourse)
      if (concepts.length === 0) return courseCards
      // Concept boxes replace the single generic lesson blurb for this course.
      // Each concept is immediately followed by its exercises, when it has
      // any; open-answer task cards stay untouched and come after, at the end.
      const exercisesByConcept = groupExercisesByConcept(getExerciseCards(selectedCourse))
      const lessonAndExercises: Card[] = concepts.flatMap((concept, index) => [
        concept,
        ...(exercisesByConcept.get(index) ?? []),
      ])
      return [...lessonAndExercises, ...courseCards.filter((card) => card.type !== 'lesson')]
    }
    return recommendedCards
  }, [section, selectedCourse, recommendedCards])

  const showFeed = section === 'suositellut' || (section === 'kurssit' && selectedCourse !== null && !isDesktop)

  const content = (
    <>
      {onboarding && (
        <SectionOnboarding
          section={onboarding}
          seen={onboardingSeen}
          onDone={() => markOnboardingSeen(onboarding)}
          onStart={() => {
            markOnboardingSeen(onboarding)
            setTour({ section: onboarding, step: 0 })
          }}
          onGoTo={(next) => {
            markOnboardingSeen(onboarding)
            handleSelectSection(next)
          }}
        />
      )}
      {tour && tourStep && (
        <CoachMark
          key={`${tour.section}-${tour.step}`}
          step={tourStep}
          index={tour.step}
          count={tourSteps.length}
          onComplete={() => setTour((t) => (t && t.step + 1 < tourSteps.length ? { ...t, step: t.step + 1 } : null))}
          onSkip={() => setTour(null)}
        />
      )}
      {section === 'etusivu' && (etusivuPage === 'esittely' ? <EsittelyPage /> : <TuePage />)}
      {section === 'mahdollistajat' && <MahdollistajatPage />}
      {section === 'kurssit' && isDesktop && (
        <div key={`${desktopCourse}-${courseView}`} className="h-full overflow-y-auto">
          {courseView === 'tavoitteet' ? (
            <div className="px-8 pt-7">
              <CourseGoalsView code={desktopCourse} />
            </div>
          ) : courseView === 'tiivistelma' ? (
            <CourseSummaryView code={desktopCourse} />
          ) : (
            <CourseTasksView code={desktopCourse} onScored={handleScored} />
          )}
        </div>
      )}
      {section === 'kurssit' && !isDesktop && !selectedCourse && (
        <CourseList onSelect={setSelectedCourse} knowledge={knowledge} targetGrade={targetGrade} />
      )}
      {section === 'osaaminen' && !tracking && <LoginPrompt />}
      {section === 'osaaminen' && tracking && (
        <Osaaminen
          targetGrade={targetGrade}
          onTargetGradeChange={setTargetGrade}
          courseGrades={courseGrades}
          onCourseGradeChange={handleCourseGradeChange}
          knowledge={knowledge}
          foundGap={foundGap}
          // The student's own order wins over the gap.
          gapLeadsFeed={
            foundGap !== null &&
            feedPrefs.courses === null &&
            getFeedCourses(targetGrade, feedPrefs, knowledge).includes(foundGap.code)
          }
        />
      )}
      {section === 'arviointi' && <EvaluationList />}
      {section === 'suositellut' && (
        <FeedInfo
          targetGrade={targetGrade}
          prefs={feedPrefs}
          onPrefsChange={handleFeedPrefsChange}
          quickTasks={quickTasks}
          longTasks={longTasks}
          cardCount={recommendedCards.length}
          courseGrades={courseGrades}
          onCourseGradeChange={handleCourseGradeChange}
          knowledge={knowledge}
          gapCode={foundGap?.code ?? null}
        />
      )}
      {showFeed && (
        <Feed
          key={section === 'kurssit' && selectedCourse ? selectedCourse : `suositellut-${targetGrade}-${quickTasks}-${longTasks}-${JSON.stringify(feedPrefs)}`}
          cards={feedCards}
          onScored={handleScored}
          onBack={section === 'kurssit' && selectedCourse ? () => setSelectedCourse(null) : undefined}
          backLabel="Takaisin kursseihin"
          intro={
            section === 'suositellut' && tracking ? (
              <FeedIntroCard
                targetGrade={targetGrade}
                courseGrades={courseGrades}
                onCourseGradeChange={handleCourseGradeChange}
              />
            ) : undefined
          }
        />
      )}
    </>
  )

  const pointsMeter = (
    <div className={`flex shrink-0 items-center ${isDesktop ? 'gap-4' : 'gap-1.5'}`}>
      {tracking && (
        <PointsMeter
          targetGrade={targetGrade}
          onOpen={() => handleSelectSection('osaaminen')}
          laptop={isDesktop}
        />
      )}
      <AccountButton laptop={isDesktop} />
    </div>
  )

  if (!isDesktop) {
    return (
      <LayoutContext.Provider value={{ isDesktop: false }}>
        <TopMenu
          active={isMenuSection(section) ? section : 'suositellut'}
          onSelect={handleSelectSection}
          extra={pointsMeter}
        />
        {content}
      </LayoutContext.Provider>
    )
  }

  return (
    <LayoutContext.Provider value={{ isDesktop: true }}>
      <div className="flex h-dvh flex-col overflow-hidden bg-page">
        <DesktopTopBar active={section} onSelect={handleSelectSection} extra={pointsMeter} />
        <div className="flex min-h-0 flex-1">
          {hasSidebar(section) && (
            <DesktopSidebar
              section={section}
              etusivuPage={etusivuPage}
              onEtusivuPageChange={setEtusivuPage}
              selectedCourse={desktopCourse}
              courseView={courseView}
              onSelectCourseView={(code, view) => {
                setSelectedCourse(code)
                setCourseView(view)
              }}
              knowledge={knowledge}
              targetGrade={targetGrade}
            />
          )}
          {/* The feed's cards are sized to this panel (index.css). */}
          {/* Framed content panel on the grid paper, as on the laptop site. */}
          <div className="grid-bg flex min-w-0 flex-1 p-4">
            <main
              className="relative min-w-0 flex-1 overflow-hidden rounded-3xl bg-surface/55 ring-1 ring-ink/5"
              style={{ '--feed-height': 'calc(100dvh - 6rem)', '--card-max-h': 'min(40rem, calc(100dvh - 11rem))' } as CSSProperties}
            >
              {content}
            </main>
          </div>
        </div>
      </div>
    </LayoutContext.Provider>
  )
}

export default App
