import { describe, expect, it } from 'vitest'
import { preferenceFit, progressFor, recommended, suggestedPlan } from './productPlanning.js'

const foundation = { id: '1', code: 'GP 1', title: 'Security Foundation', credits: 3, prerequisites: [], category: 'required' }
const analysis = { id: '2', code: 'GP 2', title: 'Database Analysis', credits: 3, prerequisites: ['GP 1'], category: 'required' }
const research = { id: '3', code: 'GP 3', title: 'Research Methods', credits: 3, prerequisites: ['GP 2'], category: 'required' }
const writing = { id: '4', code: 'GP 4', title: 'Technical Writing', credits: 3, prerequisites: [], category: 'elective' }
const next = { id: '1', start: '2027-01-01' }

const state = {
  today: '2026-12-09',
  history: [{ code: 'GP 1', status: 'transferred', credits: 3 }, { code: 'GP 4', status: 'in_progress', credits: 0 }],
  requirements: [foundation, analysis, research, writing],
  plans: [{ term: next, offerings: [{ course: analysis }] }],
  offerings: [foundation, analysis, research, writing].map((course) => ({ course })),
  goals: [], interests: [], specialization: null, careerGoal: null,
}

describe('product planning', () => {
  it('uses program requirements and distinguishes all four statuses', () => {
    const progress = progressFor(state)
    expect(progress.summary).toMatchObject({ completed: 1, totalRequired: 3 })
    expect(progress.creditTotal).toBe(3)
    expect(progress.requirements.map(({ status }) => status)).toEqual(['Completed', 'Planned', 'Remaining', 'In progress'])
    expect(suggestedPlan(state, progress.completedCodes).map(({ courses }) => courses.map(({ code }) => code)))
      .toEqual([['GP 2'], ['GP 3']])
  })

  it('uses prerequisites and an edited goal to explain recommendations', () => {
    const data = { ...state, plans: [], goals: [{ kind: 'career', description: 'Database analysis' }] }
    expect(recommended(data).map(({ code }) => code)).toEqual(['GP 2'])
    expect(recommended(data)[0].reasons).toContain('Matches your career goal: Database analysis')
    expect(recommended({ ...data, goals: [] })[0].reasons).toEqual(['Covers a remaining program requirement'])
  })

  it('requires all sessions of an offering to fit the saved time window', () => {
    const mornings = { start: '09:00', end: '12:00' }
    const meeting = { start: '09:00', end: '12:00' }
    expect(preferenceFit({ meetings: [meeting] }, mornings)).toBe('Fits preferred hours')
    expect(preferenceFit({ meetings: [meeting, { start: '11:30', end: '12:15' }] }, mornings)).toBe('Outside preferred hours')
    expect(preferenceFit({ meetings: [] }, mornings)).toBe('Meeting times unavailable')
  })
})
