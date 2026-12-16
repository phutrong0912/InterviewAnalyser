export async function collectPages(read, key, size = 50) {
  const rows = []
  const seen = new Set()
  for (;;) {
    const page = await read(rows.length, size)
    const items = page?.[key]
    if (!Array.isArray(items)) throw new Error('Invalid session list')
    for (const item of items) {
      if (!Number.isInteger(item?.id) || seen.has(item.id)) throw new Error('Session list changed')
      seen.add(item.id)
      rows.push(item)
    }
    if (items.length < size) {
      if (page.total != null && rows.length !== page.total) throw new Error('Incomplete session list')
      return rows
    }
  }
}

export function summarize(rows) {
  const completed = rows.filter(row => row.status === 'completed' && !row.is_demo)
  const scored = completed.filter(row => Number.isFinite(row.overall_score))
  const average = scored.length ? scored.reduce((sum, row) => sum + row.overall_score, 0) / scored.length : null
  return { completed, scored, average }
}
