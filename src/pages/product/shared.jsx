import { useEffect, useState } from 'react'

export function useProduct(api, path) {
  const [result, setResult] = useState(null)
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    let active = true
    api(path).then(
      (data) => { if (active) setResult({ path, data, revision }) },
      (error) => { if (active) setResult({ path, error, revision }) },
    )
    return () => { active = false }
  }, [api, path, revision])
  return {
    ...(result?.path === path ? result : {}),
    reload: () => setRevision((value) => value + 1),
    replace: (data) => setResult({ path, data, revision }),
  }
}

export function ProductHeading({ title, children }) {
  return <header className="product-heading">
    <h1>{title}</h1>
    {children && <p>{children}</p>}
  </header>
}

export function LoadProduct({ result, children }) {
  if (result.error) return <div className="card">
    <p role="alert">{result.error.message}</p>
    <button className="button button--secondary" onClick={result.reload}>Try again</button>
  </div>
  if (result.data === undefined) return <p role="status">Loading…</p>
  return children(result.data)
}

export function FormFeedback({ error, message }) {
  if (error) return <div role="alert" className="error-banner">
    {error.fields && Object.keys(error.fields).length ? <ul>
      {Object.entries(error.fields).map(([field, detail]) => <li key={field}>{detail}</li>)}
    </ul> : error.message}
  </div>
  return message ? <p role="status" className="success-banner">{message}</p> : null
}

export function ProductSearch({ label, value, onSearch }) {
  return <form className="product-search" onSubmit={(event) => {
    event.preventDefault()
    onSearch(new FormData(event.currentTarget).get('query').trim())
  }}>
    <label>{label}<input name="query" type="search" defaultValue={value} maxLength={100} /></label>
    <button className="button button--primary">Search</button>
  </form>
}

export function roundRating(value) {
  return value == null ? 'Unavailable' : `${value.toFixed(1)} / 5`
}
