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

