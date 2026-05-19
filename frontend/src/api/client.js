const baseUrl = () =>
  (import.meta.env.VITE_API_BASE || '').replace(/\/$/, '')

async function parseJson(res) {
  const text = await res.text()
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return { raw: text }
  }
}

export async function apiGet(path) {
  const res = await fetch(`${baseUrl()}${path}`, {
    headers: { Accept: 'application/json' },
  })
  const body = await parseJson(res)
  if (!res.ok) {
    const err = new Error(body?.error || `请求失败 (${res.status})`)
    err.status = res.status
    err.body = body
    throw err
  }
  return body
}

export async function apiPost(path, json) {
  const res = await fetch(`${baseUrl()}${path}`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(json ?? {}),
  })
  const body = await parseJson(res)
  if (!res.ok) {
    const err = new Error(body?.error || `请求失败 (${res.status})`)
    err.status = res.status
    err.body = body
    throw err
  }
  return body
}

export function exportCsvUrl(planId) {
  return `${baseUrl()}/api/plans/${planId}/export.csv`
}
