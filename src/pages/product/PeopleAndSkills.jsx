import { useState } from 'react'
import { Progress, ScheduleContext } from './Planning.jsx'
import { FormFeedback, LoadProduct, ProductHeading, ProductSearch } from './shared.jsx'
import { useProduct } from './useProduct.js'

export function Skills({ api }) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const result = useProduct(api, `skills?${new URLSearchParams({ q: query, category })}`)
  return <div className="product-stack">
    <ProductHeading title="Career Readiness">Explore skills and practical next steps.</ProductHeading>
    <ProductSearch label="Search skills" value={query} onSearch={setQuery} />
    <LoadProduct result={result}>{({ categories, skills }) => <>
      <label>Skill category<select value={category} onChange={(event) => setCategory(event.target.value)}>
        <option value="">All categories</option>
        {categories.map((item) => <option key={item}>{item}</option>)}
      </select></label>
      {!skills.length && <p role="status">No skills match. Clear your search or choose another category.</p>}
      <div className="product-grid">
        {skills.map((skill) => <details className="card product-tile" key={skill.id}>
          <summary>{skill.name}</summary>
          {skill.category && <p className="status-pill">{skill.category}</p>}
          <p>{skill.description ?? 'No description available yet.'}</p>
          {skill.nextStep && <p><strong>Next step</strong> {skill.nextStep}</p>}
          {skill.resource && <a href={skill.resource} target="_blank" rel="noreferrer">Open {skill.name} resource ↗</a>}
        </details>)}
      </div>
    </>}</LoadProduct>
  </div>
}

export function Account({ api, role }) {
  const result = useProduct(api, 'account')
  return <div className="product-stack">
    <ProductHeading title="My account">{role === 'advisor' ? 'Academic advisor' : 'Course review moderator'}</ProductHeading>
    <LoadProduct result={result}>{(account) => <section className="card">
      <h2>{account.name}</h2><p>{account.email}</p>
      <p>{role === 'advisor' ? 'Use Advising to manage your assigned students.' : 'Use Moderation to review course feedback.'}</p>
    </section>}</LoadProduct>
  </div>
}

function CreateRecord({ api }) {
  const [feedback, setFeedback] = useState({})
  const [busy, setBusy] = useState(false)
  return <section className="card product-stack">
    <h2>Create a student record</h2>
    <p>The new record is assigned to you. An administrator can provision sign-in separately.</p>
    <form className="product-stack" onSubmit={async (event) => {
      event.preventDefault()
      setBusy(true)
      setFeedback({})
      try {
        const form = new FormData(event.currentTarget)
        const student = await api('advising', 'POST', { fullName: form.get('fullName'), email: form.get('email') })
        window.location.hash = `#/advising/${student.id}`
      } catch (error) { setFeedback({ error }) }
      finally { setBusy(false) }
    }}>
      <label>Full name<input name="fullName" required minLength={2} maxLength={150} /></label>
      <label>Student email<input type="email" name="email" required maxLength={255} /></label>
      <button className="button button--primary" disabled={busy}>Create and assign</button>
      <FormFeedback {...feedback} />
    </form>
  </section>
}

export function Advising({ api }) {
  const [query, setQuery] = useState('')
  const result = useProduct(api, `advising?q=${encodeURIComponent(query)}`)
  return <div className="product-stack">
    <ProductHeading title="Advising">Search assigned students by name, email, or record ID.</ProductHeading>
    <ProductSearch label="Search assigned students" value={query} onSearch={setQuery} />
    <LoadProduct result={result}>{(rows) => <section className="card">
      <h2>Assigned students</h2>
      {rows.length ? <ul className="course-list">{rows.map((row) => <li key={row.id}>
        <div><strong><a href={`#/advising/${row.id}`}>{row.fullName}</a></strong>
          <span>{row.email} · Record {row.id}</span></div><span>{row.status ?? 'Status unavailable'}</span>
      </li>)}</ul> : <p>No assigned students match. Try a shorter search or create a record below.</p>}
    </section>}</LoadProduct>
    <CreateRecord api={api} />
  </div>
}

export function AdvisingDetail({ api, id }) {
  const result = useProduct(api, `advising/${id}`)
  const [feedback, setFeedback] = useState({})
  const [busy, setBusy] = useState(false)
  return <div className="product-stack">
    <a href="#/advising">← Back to assigned students</a>
    <FormFeedback {...feedback} />
    <LoadProduct result={result}>{(student) => <>
      <ProductHeading title={student.fullName}>{student.email} · Record {student.id} · {student.status ?? 'Status unavailable'}</ProductHeading>
      <section className="card product-stack">
        <h2>Advising record</h2>
        <p>Account status: {student.accountStatus}</p>
        <p>Interests: {student.interests.join(', ') || 'None recorded'}</p>
        <p>Specialization: {student.plan.specialization ?? 'None selected'}</p>
        {student.plan.goals.length > 0 && <ul>{student.plan.goals.map((goal) => <li key={goal.id}>{goal.kind}: {goal.description}</li>)}</ul>}
        <form className="product-stack" onSubmit={async (event) => {
          event.preventDefault()
          setBusy(true)
          setFeedback({})
          try {
            const form = new FormData(event.currentTarget)
            const preferredName = form.get('preferredName')
            const careerGoal = form.get('careerGoal').trim()
            await api(`advising/${id}`, 'PATCH', { preferredName, ...(careerGoal !== student.careerGoal && { careerGoal }) })
            result.reload()
            setFeedback({ message: 'Advising changes saved.' })
          } catch (error) { setFeedback({ error }) }
          finally { setBusy(false) }
        }}>
          <label>Preferred name<input name="preferredName" required minLength={2} maxLength={60} defaultValue={student.preferredName} /></label>
          <label>Career goal<textarea name="careerGoal" rows={3} maxLength={500} defaultValue={student.careerGoal} /></label>
          <button className="button button--primary" disabled={busy}>Save advising changes</button>
        </form>
        <h3>Advisor changes</h3>
        {student.events.length ? <ul>{student.events.map((event) => <li key={event.id}>
          {event.advisor} · {new Date(event.date).toLocaleString()} · {event.fields.map((field) =>
            ({ preferredName: 'Preferred name', careerGoal: 'Career goal' })[field] ?? field).join(', ')}
        </li>)}</ul> : <p>No advisor changes recorded.</p>}
      </section>
      <Progress data={student.plan} />
      <ScheduleContext data={student.plan} includePlans />
      <section className="card">
        <h2>Course history</h2>
        <p>Source: GradPath course records.</p>
        {student.plan.history.length ? <ul className="course-list">{student.plan.history.map((course) =>
          <li key={course.id}><strong>{course.code} {course.title}</strong><span>{course.status.replace('_', ' ')}</span></li>,
        )}</ul> : <p>No course history recorded.</p>}
      </section>
    </>}</LoadProduct>
  </div>
}
