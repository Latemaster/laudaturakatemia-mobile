# Course knowledge, flags, points and predicted grade

Three things that used to share one number are separate:

| | What it answers | Where it shows | Comes from |
| --- | --- | --- | --- |
| Points | What have I done? | plus animation, levels (Taso), course progress bars | best points per exercise |
| Target grade | How far is my goal? | the rings on Osaaminen and in the top bar | points, capped per course |
| Predicted grade | What would I get now? | its own card on Osaaminen | course knowledge |

Course knowledge also steers the Suositellut feed.

Code: `src/data/knowledge.ts`, `coursePoints.ts`, `foundGap.ts`, `feed.ts`, `points.ts`, `studyPlans.ts` (`getCourseRelevance`). Checked by `npm run check:knowledge`.

## Course knowledge

    knowledge = (priorWeight x prior + earned) / (priorWeight + attempted)

- **earned / attempted** are points: what the student got, out of what was on offer in the tasks they tried. A quick exercise is 1 point. An open task counts its Pisteytys once every criterion is marked and saved. Tasks without a rubric give no evidence.
- **Only the first attempt at a card counts.** Points keep the best score, so a retry can still earn points; it just says nothing about knowledge once the solution has been shown.
- **prior** is the course grade: 4 is 10 %, 7 is 50 %, 10 is 90 %, linear. `priorWeight` is 2 points (two quick exercises). Without a grade it is 0, so one right answer is 100 %.
- Without a grade and without attempts the course is "ei tietoa".

The same formula runs per theme, with the course's grade as the prior.

## Course flags: Keskity and Vahva

A course's box carries at most one flag: **Keskity** (red edge and badge) or **Vahva** (green). Everything else is plain. Code: `src/data/courseFlags.ts`.

    readiness = knowledge + 0.15 x progress
    required  = B 40 %, C 50 %, M 60 %, E 70 %, L 80 %

- **Vahva**: readiness at least required + 10 points, but never more than 85 % is asked (a 10 is Vahva even for L). Compared in whole percentages.
- **Keskity**: (required - readiness) x (0.5 + 0.5 x relevance) is at least 0.08. Relevance is the course's plan relevance; a course outside the plan, or only in an optional tier ("Kertaa jos aikaa" for M, "Lisänä" for E), never gets Keskity.
- A course with neither a grade nor answers has no flag.

So the same grades flag differently by goal: a 5 in MAA4 is Keskity for B, a 6 is not; for M a 7 in MAA2 is Keskity, an 8 plain, a 9 Vahva. Collecting a course's points pushes it out of Keskity and towards Vahva.

**Course certainty** = attempted / (2 + attempted): the share of a course's estimate that rests on answers. It is the feed's uncertainty boost.

## Course progress bar

Points earned out of the points the course offers (quick exercises plus rubric maximums). It survives a reload. It says nothing about knowledge.

## Target ring

- The target needs `WEEKLY_POINTS_GOAL` x 8 weeks, the same figure as in Edistyminen ajan mittaan: B 80, C 112, M 160, E 224, L 280.
- Each plan course has a **quota** of that, in proportion to its **relevance**: 1 in the plan's first tier, then evenly less (M: 1, 2/3, 1/3).
- A quota never exceeds what the course offers; the rest is shared among the other courses the same way.
- Points from a course count up to **1.5 x its quota**. Courses outside the plan don't count.
- Course grades don't count. Every point still counts in the raw total and the checkpoints. Reaching a checkpoint raises the student's level (Taso 1 at the start).

While all rubrics are drafts, the published app offers 150 points, so M, E and L need 150. The limit lifts as rubrics are reviewed. With the draft rubrics the quotas add up to the full goal.

## Predicted grade

Mean of the ten courses' predictions, equally weighted, through `predictGrade`. A course with nothing known counts as 0, so four strong courses predict B, not L. With nothing known at all the prediction is "–". The prediction leans low on purpose, so doing tasks tends to raise it rather than drop it.

Per course it is the knowledge formula with two changes (`knowledge.ts`, `courseGrades.ts`):

- **The prior is the course grade on the exam scale, not 4 = 10 % ... 10 = 90 %.** The grade is placed on an assumed curve of pitkä matematiikka course grades (mean 7.5, sd 1.2), lowered by 0.4 sd for caution. That rank is read against the yo grade shares the board uses (L 5, E 15, M 20, C 24, B 20, A 11, I 5 %) and interpolated inside that grade's point band. Result: 6 → A (13 %), 7 → B (22 %), 8 → C (35 %), 8.5 → M (45 %), 9 → E (58 %), 9.3 → E (65 %), 10 → L (76 %). Esitiedot's "≈ E" per grade uses the same mapping.
- **A right quick exercise counts 60 %** (`QUICK_EXAM_VALUE`): they are easier than exam tasks. Open tasks count their points in full.

Course knowledge for the flags and the feed is unchanged.

**Certainty** follows the student's points, the same ones Edistyminen ajan mittaan draws (`laudatur.points`: right quick exercises 1 p, open tasks their scored points), so the chart explains the bar. Course grades give at most 20 % (all ten filled), and the other 80 % fills as the points reach 400 (`getPredictionCertainty`, computed on Osaaminen). Wrong answers add nothing, and open tasks scored in Arviointi count only if they gave points. In words, from the shown whole percentage: Epävarma under 50 %, Kohtalainen 50–75 % (150 points with all grades), Varma from 75 % (275 points). The bar is one continuous bar from epävarma to varma, red to amber to green, with "Ennusteen varmuus" and the percentage above it and nothing under it: explanations live in the card's info box. While the open tasks are drafts the published app has 150 points of quick exercises, so it tops out at Kohtalainen (50 %). The card also opens the esitiedot.

**Found gap.** When an answer lowers the shown percentage and its course is below 65 %, Osaaminen says "Löytyi aukko: MAA6 Derivaatta" and the course leads the feed. It ends when the course is back at its earlier percentage. Stored in `laudatur.foundGap`.

## Suositellut feed

    priority = (1 - knowledge) x (0.5 + 0.5 x (1 - certainty)) x relevance

- The plan's courses fall into three groups: below 65 %, no data, strong. Each is ranked by priority (`getThemePriority`), ties in plan order; an unknown course counts as knowledge 0. A found gap goes first. Syötteen asetukset lists the groups in that order, so the list matches what the feed gives.
- Inside a course the weakest theme's quick exercises come first. Long tasks run from easy to hard (only MAA2's are tagged with themes).
- Every ten tasks: 7 from courses below 65 %, 2 from strong courses, 1 from a course with no data. The three highest-ranked courses of each group take turns.
- At most 3 of ten from one course. When a group has nothing left, its turns go to the next group; the cap gives way only when too few courses have tasks left.
- A student's own order in Syötteen asetukset turns all this off and rotates the list as before.
- Answered cards come last. The order is set when the feed opens, never under the student's thumb.

## Examples (target M, published content)

| Student | Flags | Prediction | Certainty | Ring | First ten tasks |
| --- | --- | --- | --- | --- | --- |
| 11/12 right in each of MAA2-5, rest empty | MAA2-5 Vahva, rest none | B (22 %) | 9 % | 44 / 150 p | MAA 6 7 2 9 6 7 9 6 3 7 |
| Grades only (10 9 8 7 5 4 6 7 8 5) | MAA2-3 Vahva; MAA5-7, MAA9 Keskity | B (27 %) | 20 % | 0 / 150 p | MAA 7 6 3 5 7 6 5 7 2 6 |
| New student | none | – | 0 % | 0 / 150 p | MAA 2 3 6 2 3 6 2 3 6 7 |

MAA8 is not in the app, so "MAA6-8" is MAA6 and MAA7.

## Stored data

- `laudatur.knowledge` stays at version 1. An attempt may have `max` (points, 1 when absent) and `result` is any number from 0 to 1. Old attempts load as they are; the removed pre-poll's `polls` are ignored, as before.
- `tasksBackfilled`: open tasks scored in full before this change are copied in once.
- `laudatur.points`, `laudatur.courseGrades`, `laudatur.feedPrefs` and `laudatur.targetGrade` are unchanged.
