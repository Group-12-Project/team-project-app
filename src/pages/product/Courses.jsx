import { useId, useState } from 'react'
import { FormFeedback, LoadProduct, ProductHeading, ProductSearch } from './shared.jsx'
import { useProduct } from './useProduct.js'

function roundRating(value) {
  return value == null ? 'Unavailable' : `${value.toFixed(1)} / 5`
}

function ratingSummary(course) {
  return course.reviewCount ? `${roundRating(course.averages.rating)} · ${course.reviewCount} published` : 'Not yet rated'
}

function Comparison({ courses, dimensions }) {
  return <section className="card" aria-labelledby="comparison-heading">
    <h2 id="comparison-heading">Course comparison</h2>
    <p>Community ratings use a 1–5 scale. For the five characteristics, 5 means most intensive.</p>
    <div className="product-table-wrap" tabIndex={0} aria-label="Scrollable course comparison">
      <table className="product-table">
        <thead><tr><th scope="col">Characteristic</th>{courses.map((course) => <th scope="col" key={course.id}>{course.code ?? course.title}</th>)}</tr></thead>
        <tbody>
          <tr><th scope="row">Catalog credits</th>{courses.map((course) => <td key={course.id}>{course.credits}</td>)}</tr>
          <tr><th scope="row">Community overall</th>{courses.map((course) => <td key={course.id}>{ratingSummary(course)}</td>)}</tr>
          {dimensions.map(({ key, label }) => <tr key={key}><th scope="row">{label}</th>
            {courses.map((course) => <td key={course.id}>{roundRating(course.averages?.[key])}</td>)}
          </tr>)}
        </tbody>
      </table>
    </div>
  </section>
}

export function Courses({ api, ratings = false }) {
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState([])
  const result = useProduct(api, `courses?q=${encodeURIComponent(query)}`)
  return <div className="product-stack">
    <ProductHeading title={ratings ? 'Course ratings' : 'Classes'}>
      {ratings ? 'Choose a course to read reviews or submit your own.' : 'Search catalog courses by code, title, or keyword.'}
    </ProductHeading>
    <ProductSearch label="Search courses" value={query} onSearch={setQuery} />
    <LoadProduct result={result}>{({ courses, dimensions }) => <>
      {!ratings && selected.length > 0 && <Comparison courses={selected} dimensions={dimensions} />}
      {!courses.length && <p role="status">No matching courses. Try a shorter keyword or clear the search.</p>}
      <div className="product-grid">
        {courses.map((course) => {
          const checked = selected.some(({ id }) => id === course.id)
          return <article className="card product-tile" key={course.id}>
            <h2><a href={`#/${ratings ? 'ratings' : 'classes'}/${course.id}`}>{course.code && `${course.code} · `}{course.title}</a></h2>
            <p>{course.credits} credits · {ratingSummary(course)}</p>
            <p>{course.description ?? 'Catalog description unavailable.'}</p>
            {!ratings && <label className="product-check">
              <input type="checkbox" checked={checked} disabled={!checked && selected.length === 3}
                onChange={() => setSelected((current) => checked ? current.filter(({ id }) => id !== course.id) : [...current, course])} />
              Compare {course.code ?? course.title}
            </label>}
          </article>
        })}
      </div>
      {!ratings && selected.length === 3 && <p role="status">Comparing three courses. Deselect one to add another.</p>}
    </>}</LoadProduct>
  </div>
}

function RatingControl({ name, label, initial }) {
  const id = useId()
  return <div className="product-field">
    <label htmlFor={id}>{label}</label>
    <select id={id} name={name} required defaultValue={initial ?? ''}>
      <option value="">Choose a rating</option>
      {[1, 2, 3, 4, 5].map((rating) => <option key={rating} value={rating}>{rating}</option>)}
    </select>
  </div>
}

function ReviewForm({ api, id, onSaved }) {
  const result = useProduct(api, `reviews/${id}`)
  const [feedback, setFeedback] = useState({})
  const [busy, setBusy] = useState(false)
  return <section className="card">
    <h2>Your review</h2>
    <LoadProduct result={result}>{({ eligible, review, dimensions }) => eligible ? <>
      <p>One review per completed course. New feedback and edits go to moderation before publication.</p>
      {review && <p>Review status: <strong>{review.status === 'approved' ? 'Published' : review.status === 'pending' ? 'Pending review' : 'Rejected'}</strong></p>}
      <p>Use 1 for least intensive and 5 for most intensive on the five characteristics. Overall, 5 is the highest rating.</p>
      <form className="product-stack" key={review?.id ?? 'new'} onSubmit={async (event) => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        setBusy(true)
        setFeedback({})
        try {
          await api(`reviews/${id}`, 'PUT', {
            text: data.get('text'), rating: Number(data.get('rating')),
            ...Object.fromEntries(dimensions.map(({ key }) => [key, Number(data.get(key))])),
          })
          setFeedback({ message: 'Review submitted for moderation.' })
          result.reload()
          onSaved()
        } catch (error) { setFeedback({ error }) }
        finally { setBusy(false) }
      }}>
        <div className="product-grid compact">
          <RatingControl name="rating" label="Overall rating" initial={review?.rating} />
          {dimensions.map(({ key, label }) => <RatingControl key={key} name={key} label={label} initial={review?.[key]} />)}
        </div>
        <label>Written feedback<textarea name="text" rows={4} minLength={5} maxLength={2000} required defaultValue={review?.text ?? ''} /></label>
        <button className="button button--primary" disabled={busy}>{review ? 'Update review' : 'Submit review'}</button>
      </form>
    </> : <p>Student and alumni accounts can review a course after it appears as completed or transferred in their GradPath history.</p>}</LoadProduct>
    <FormFeedback {...feedback} />
  </section>
}

export function CourseDetail({ api, id, ratings }) {
  const result = useProduct(api, `courses/${id}`)
  return <div className="product-stack">
    <a className="product-back" href={ratings ? '#/ratings' : '#/classes'}>← Back to {ratings ? 'course ratings' : 'classes'}</a>
    <LoadProduct result={result}>{(course) => <>
      <ProductHeading title={course.title}>{course.code && `${course.code} · `}{course.credits} credits</ProductHeading>
      <section className="card">
        <h2>Catalog information</h2>
        <p>GradPath catalog record. Confirm offerings with your institution.</p>
        <p>{course.description ?? 'No catalog description available.'}</p>
        {course.outcomes && <><h3>Learning outcomes</h3><p>{course.outcomes}</p></>}
        <h3>Prerequisites</h3>
        <p>{course.prerequisites.join(', ') || 'No prerequisites listed.'}</p>
      </section>
      <section className="card">
        <h2>Community reviews</h2>
        <p><strong>{ratingSummary(course)}</strong></p>
        <p>Ratings use a 1–5 scale. For the five characteristics, 5 means most intensive.</p>
        <dl className="definition-grid">{course.dimensions.map(({ key, label }) => <div key={key}>
          <dt>{label}</dt><dd>{roundRating(course.averages?.[key])}</dd>
        </div>)}</dl>
        {!course.reviews.length && <p>No published reviews yet. Eligible students can share the first one.</p>}
        {course.reviews.map((review) => <article className="product-review" key={review.id}>
          <strong>{review.contributor} · {review.rating} / 5</strong>
          {review.text && <p>{review.text}</p>}
          <p>{course.dimensions.map(({ key, label }) => `${label}: ${review[key] ?? 'Unavailable'}`).join(' · ')}</p>
        </article>)}
        {!ratings && <a href={`#/ratings/${course.id}`}>View or write a review</a>}
      </section>
    </>}</LoadProduct>
    {ratings && result.data && <ReviewForm api={api} id={id} onSaved={result.reload} />}
  </div>
}

export function Moderation({ api }) {
  const result = useProduct(api, 'moderation')
  const [feedback, setFeedback] = useState({})
  const [busy, setBusy] = useState(false)
  async function decide(review, status) {
    setBusy(true)
    setFeedback({})
    try {
      await api(`moderation/${review.id}`, 'PATCH', { status, version: review.version })
      result.reload()
      setFeedback({ message: status === 'approved' ? 'Review published.' : 'Review rejected.' })
    } catch (error) { setFeedback({ error }) }
    finally { setBusy(false) }
  }
  return <div className="product-stack">
    <ProductHeading title="Review moderation">Review course feedback before making it public.</ProductHeading>
    <FormFeedback {...feedback} />
    <LoadProduct result={result}>{({ reviews, dimensions }) => reviews.length ? reviews.map((review) => <article key={review.id} className="card">
      <h2>{review.courseCode} · {review.courseTitle}</h2>
      <p>Overall {review.rating} / 5</p><p>{review.text}</p>
      <p>{dimensions.map(({ key, label }) => `${label}: ${review[key] ?? 'Unavailable'}`).join(' · ')}</p>
      <div className="product-actions">
        <button className="button button--primary" disabled={busy} onClick={() => decide(review, 'approved')}>Publish review</button>
        <button className="button button--secondary" disabled={busy} onClick={() => decide(review, 'rejected')}>Reject review</button>
      </div>
    </article>) : <p role="status">No reviews are waiting for moderation.</p>}</LoadProduct>
  </div>
}
