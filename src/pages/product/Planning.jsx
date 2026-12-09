import { useState } from 'react'
import { preferenceFit, progressFor, recommended, suggestedPlan } from '../../services/productPlanning.js'
import { FormFeedback, LoadProduct, ProductHeading } from './shared.jsx'
import { useProduct } from './useProduct.js'

const termLabel = (term) => `${term.name} ${term.year}`
const total = (offerings) => offerings.reduce((sum, offering) => sum + offering.course.credits, 0)
const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
function CourseLink({ course }) {
  return <a href={`#/classes/${course.id}`}>{course.code} · {course.title}</a>
}

export function Progress({ data }) {
  const { creditTotal, summary, requirements } = progressFor(data)
  return <section className="card">
    <h2>Degree progress</h2>
    <p>{data.program ?? 'No program is assigned yet.'} · Source: GradPath program records.</p>
    {data.requiredCredits != null && <p><strong>{creditTotal} / {data.requiredCredits} credits</strong> · {Math.max(0, data.requiredCredits - creditTotal)} remaining</p>}
    {summary.totalRequired > 0 && <p>{summary.completed} of {summary.totalRequired} required courses completed ({summary.percentage}%).</p>}
    {requirements.length ? <ul className="course-list">{requirements.map((course) =>
      <li key={course.id}><CourseLink course={course} /><span>{course.category === 'required' ? 'Required' : 'Elective'} · {course.status}</span></li>,
    )}</ul> : <p>Program requirements will appear once a program with a published curriculum is assigned.</p>}
  </section>
}

export function ScheduleContext({ data, includePlans = false }) {
  const current = data.history.filter((item) => item.status === 'in_progress' &&
    (!item.term?.end || !data.today || item.term.end >= data.today))
  return <>
    <section className="card">
      <h2>Current schedule</h2>
      {current.length ? <ul className="course-list">{current.map((course) => <li key={course.id}>
        <strong>{course.code} {course.title}</strong><span>{course.term ? termLabel(course.term) : 'Term unavailable'}</span>
      </li>)}</ul> : <p>No current courses are recorded.</p>}
    </section>
    {includePlans && <section className="card">
      <h2>Saved semester plans</h2>
      {data.plans.some(({ offerings }) => offerings.length) ? data.plans.filter(({ offerings }) => offerings.length > 0).map((plan, index) =>
        <div key={`${plan.term.id}-${index}`}><h3>{termLabel(plan.term)}</h3>
          <p>{total(plan.offerings)} planned credits</p>
          <ul>{plan.offerings.map((offering) => <li key={offering.id}><CourseLink course={offering.course} /></li>)}</ul>
        </div>,
      ) : <p>No upcoming courses are saved yet.</p>}
    </section>}
  </>
}

function TermPlanner({ data, api, replace }) {
  const [chosen, setChosen] = useState('')
  const [feedback, setFeedback] = useState({})
  const [busy, setBusy] = useState(false)
  const term = data.terms.find(({ id }) => id === chosen) ?? data.terms[0]
  const offerings = data.offerings.filter(({ termId }) => termId === term?.id)
  const saved = data.plans.filter((plan) => plan.term.id === term?.id).flatMap((plan) => plan.offerings)
  const savedIds = new Set(saved.map((offering) => offering.id))
  const savedCourses = new Set(saved.map((offering) => offering.course.id))
  async function change(offering, add) {
    setBusy(true)
    setFeedback({})
    try {
      replace(await api(`planning/${offering.id}`, add ? 'PUT' : 'DELETE'))
      setFeedback({ message: add ? 'Course added to your plan.' : 'Course removed from your plan.' })
    } catch (error) { setFeedback({ error }) }
    finally { setBusy(false) }
  }
  return <section className="card product-stack">
    <h2>Future semester planner</h2>
    <FormFeedback {...feedback} />
    {!term ? <p>No future terms are in the catalog. Check back when offerings are published.</p> : <>
      <label>Planning term<select value={term.id} onChange={(event) => setChosen(event.target.value)}>
        {data.terms.map((item) => <option key={item.id} value={item.id}>{termLabel(item)}</option>)}
      </select></label>
      <div role="status" className="product-summary">
        <strong>{termLabel(term)}</strong>
        <p>{saved.length} {saved.length === 1 ? 'course' : 'courses'} · {total(saved)} planned credits</p>
        {saved.length > 0 && <p>{saved.map((item) => item.course.code).join(', ')}</p>}
      </div>
      {!offerings.length && <p>No offerings for this term yet. Try another term.</p>}
      <ul className="course-list planner-offerings">{offerings.map((offering) => {
        const selected = savedIds.has(offering.id)
        const duplicate = !selected && savedCourses.has(offering.course.id)
        return <li key={offering.id}>
          <div>
            <strong><CourseLink course={offering.course} /></strong>
            <span>Section {offering.section} · {offering.course.credits} credits · {offering.delivery.replace('_', ' ')}</span>
            <span>{offering.meetings.map(({ day, start, end }) => `${days[day] ?? 'Day'} ${start}–${end}`).join(', ') || 'Meeting times unavailable'}</span>
            <span className="status-pill">{preferenceFit(offering, data.preferences)}</span>
          </div>
          <button className={`button button--${selected ? 'secondary' : 'primary'}`} disabled={busy || duplicate}
            aria-label={`${selected ? 'Remove' : 'Add'} ${offering.course.code} section ${offering.section}`}
            onClick={() => change(offering, !selected)}>{selected ? 'Remove' : duplicate ? 'Other section selected' : 'Add'}</button>
        </li>
      })}</ul>
    </>}
  </section>
}

export function Schedule({ api }) {
  const result = useProduct(api, 'planning')
  return <div className="product-stack">
    <ProductHeading title="Schedule and degree progress">Track your requirements and save a plan for an upcoming term.</ProductHeading>
    <LoadProduct result={result}>{(data) => {
      const { completedCodes } = progressFor(data)
      const suggestion = suggestedPlan(data, completedCodes)
      return <>
        <Progress data={data} />
        <ScheduleContext data={data} />
        <TermPlanner api={api} data={data} replace={result.replace} />
        {suggestion.length > 0 && <section className="card">
          <h2>Suggested course sequence</h2>
          <p>Based on remaining requirements, recorded prerequisites, and courses with upcoming offerings. Confirm exact terms before enrolling.</p>
          <ol>{suggestion.map((semester) => <li key={semester.semester}>
            {semester.courses.map((course) => course.code).join(', ')} · {semester.credits} credits
          </li>)}</ol>
        </section>}
      </>
    }}</LoadProduct>
  </div>
}

export function Preferences({ api }) {
  const result = useProduct(api, 'planning')
  const [feedback, setFeedback] = useState({})
  const [busy, setBusy] = useState(false)
  async function save(start, end) {
    setBusy(true)
    setFeedback({})
    try {
      await api('preferences', 'PUT', { start, end })
      result.reload()
      setFeedback({ message: start ? 'Preferred class hours saved.' : 'Preferred class hours cleared.' })
    } catch (error) { setFeedback({ error }) }
    finally { setBusy(false) }
  }
  return <div className="product-stack">
    <ProductHeading title="Preferences">Set the local class hours you prefer. The planner compares offering times with this window.</ProductHeading>
    <FormFeedback {...feedback} />
    <LoadProduct result={result}>{({ preferences }) => <form className="card product-stack" key={`${preferences.start}-${preferences.end}`} onSubmit={(event) => {
      event.preventDefault()
      const form = new FormData(event.currentTarget)
      save(form.get('start'), form.get('end'))
    }}>
      <div className="product-grid compact">
        <label>Preferred start<input required type="time" name="start" defaultValue={preferences.start ?? ''} /></label>
        <label>Preferred end<input required type="time" name="end" defaultValue={preferences.end ?? ''} /></label>
      </div>
      <div className="product-actions">
        <button className="button button--primary" disabled={busy}>Save preferences</button>
        <button className="button button--secondary" type="button" disabled={busy || !preferences.start} onClick={() => save('', '')}>Clear preference</button>
      </div>
      <a href="#/schedule">View time matches in the planner</a>
    </form>}</LoadProduct>
  </div>
}

export function Goals({ api }) {
  const result = useProduct(api, 'planning')
  const [editing, setEditing] = useState(null)
  const [feedback, setFeedback] = useState({})
  const [busy, setBusy] = useState(false)
  async function mutate(path, method, body) {
    setBusy(true)
    setFeedback({})
    try {
      await api(path, method, body)
      setEditing(null)
      result.reload()
      setFeedback({ message: method === 'DELETE' ? 'Goal removed.' : 'Goal saved.' })
    } catch (error) { setFeedback({ error }) }
    finally { setBusy(false) }
  }
  return <div className="product-stack">
    <ProductHeading title="Goals and recommendations">Save your goals and see why eligible courses are suggested.</ProductHeading>
    <FormFeedback {...feedback} />
    <LoadProduct result={result}>{(data) => {
      const suggestions = recommended(data)
      return <>
        <section className="card product-stack">
          <h2>Your goals</h2>
          {data.careerGoal && <p>Profile goal: {data.careerGoal} · <a href="#/profile/edit">Edit profile goal</a></p>}
          {!data.goals.length && <p>Add an academic, specialization, or career goal to get more relevant ideas.</p>}
          {data.goals.length > 0 && <ul className="course-list">{data.goals.map((goal) => <li key={goal.id}>
            <span><strong>{goal.kind}</strong> · {goal.description}</span>
            <div className="product-actions">
              <button className="button button--secondary" disabled={busy} onClick={() => setEditing(goal)}>Edit</button>
              <button className="button button--secondary" disabled={busy} onClick={() => mutate(`goals/${goal.id}`, 'DELETE')}>Remove</button>
            </div>
          </li>)}</ul>}
          <form className="product-stack" key={editing?.id ?? `new-${data.goals.length}`} onSubmit={(event) => {
            event.preventDefault()
            const form = new FormData(event.currentTarget)
            mutate(editing ? `goals/${editing.id}` : 'goals', editing ? 'PATCH' : 'POST', {
              kind: form.get('kind'), description: form.get('description'),
            })
          }}>
            <label>Goal type<select name="kind" defaultValue={editing?.kind ?? 'academic'}>
              <option value="academic">Academic</option><option value="specialization">Specialization</option><option value="career">Career</option>
            </select></label>
            <label>Goal description<input name="description" required minLength={3} maxLength={250} defaultValue={editing?.description ?? ''} /></label>
            <div className="product-actions">
              <button className="button button--primary" disabled={busy}>{editing ? 'Update goal' : 'Add goal'}</button>
              {editing && <button className="button button--secondary" type="button" onClick={() => setEditing(null)}>Cancel</button>}
            </div>
          </form>
        </section>
        <section className="card product-stack">
          <h2>Recommended courses</h2>
          <p>Planning guidance. Confirm program requirements and space with your advisor.</p>
          {!suggestions.length && <p>No matching course suggestions. Try adding a specific subject as a goal or interest, or check upcoming classes.</p>}
          {suggestions.map((course) => <article className="product-review" key={course.id}>
            <strong><CourseLink course={course} /></strong><ul>{course.reasons.map((reason,index) => <li key={index}>{reason}</li>)}</ul>
          </article>)}
        </section>
      </>
    }}</LoadProduct>
  </div>
}
