import { useEffect, useState } from 'react'

const fieldNames = {
  preferredName: 'Preferred name',
  academicInterests: 'Academic interests',
  careerGoal: 'Career / academic goal',
}
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

export default function ProfileHistory({ profile, load }) {
  const [result, setResult] = useState(null)
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    let active = true
    load().then((events) => {
      if (active) setResult({ profile, retry, events })
    }).catch(() => {
      if (active) setResult({ profile, retry, error: true })
    })
    return () => { active = false }
  }, [load, profile, retry])

  const current = result?.profile === profile && result.retry === retry ? result : null
  return (
    <section className="card profile-history" aria-labelledby="profile-history-heading">
      <h2 id="profile-history-heading">Profile change history</h2>
      {!current && <p role="status">Loading profile history…</p>}
      {current?.error && <>
        <p role="alert">We could not load your profile history.</p>
        <button className="button button--secondary" onClick={() => setRetry((count) => count + 1)}>Retry history</button>
      </>}
      {current?.events?.length === 0 && <p>No profile changes recorded yet.</p>}
      {current?.events?.length > 0 && <ol className="profile-history__list">
        {current.events.map(({ id, changedAt, changedFields }) => (
          <li key={id}>
            <time dateTime={changedAt}>{dateFormat.format(new Date(changedAt))}</time>
            <p>{changedFields.map((field) => Object.hasOwn(fieldNames, field) ? fieldNames[field] : 'Profile field').join(', ')}</p>
          </li>
        ))}
      </ol>}
    </section>
  )
}
