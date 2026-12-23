// Compare the cited URL with the original record, without following any link.
function expectedId(url) {
  if (typeof url !== 'string') return
  const formats = [
    [/^https:\/\/www\.linkedin\.com\/ad-library\/detail\/(\d+)$/, ''],
    [/^https:\/\/www\.facebook\.com\/ads\/library\/\?id=(\d+)$/, 'meta-'],
    [/^https:\/\/adstransparency\.google\.com\/advertiser\/AR\d+\/creative\/(CR\d+)$/, 'google-'],
    [/^https:\/\/library\.tiktok\.com\/ads\/detail\/\?ad_id=(\d+)$/, 'tiktok-']
  ]
  for (const [re, prefix] of formats) {
    const match = re.exec(url)
    if (match) return prefix + match[1]
  }
}

export function check(records, lines) {
  const items = Array.isArray(records) ? records : records?.items
  if (!Array.isArray(items) || !items.length) throw Error('Add search results as an array or an object with items.')
  const sources = new Map()
  for (const [i, row] of items.entries()) {
    const {id, source_url} = row ?? {}
    if (typeof id !== 'string' || expectedId(source_url) !== id)
      throw Error('Check the ID and source URL in record ' + (i + 1) + '. Use the original strings from search_ads.')
    if (sources.has(id) && sources.get(id) !== source_url)
      throw Error('Conflicting sources for record ' + (i + 1) + '.')
    sources.set(id, source_url)
  }
  const used = new Set()
  const rows = []
  for (const [i, line] of lines.split(/\r?\n/).entries()) {
    if (!line.trim()) continue
    const [id, url, extra] = line.trim().split(/\s+/)
    let status = 'match'
    if (!url || extra) status = 'expected ID and URL'
    else if (!sources.has(id)) status = 'ID missing from sample'
    else if (url !== sources.get(id)) status = 'wrong URL for this ID'
    else if (used.has(id)) status = 'repeat citation'
    else used.add(id)
    rows.push({line: i + 1, status})
  }
  if (!rows.length) throw Error('Enter at least one citation.')
  return {distinct: used.size, rows, valid: rows.every(r => r.status === 'match')}
}

if (typeof process !== 'undefined' && process.versions?.node) {
  const {pathToFileURL} = await import('node:url')
  if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const {readFileSync} = await import('node:fs')
    try {
      const [, , src, refs] = process.argv
      if (!src || !refs) throw Error('Usage: node check.mjs results.json citations.txt')
      const result = check(JSON.parse(readFileSync(src, 'utf8')), readFileSync(refs, 'utf8'))
      console.log(JSON.stringify(result, null, 2))
      if (!result.valid) process.exitCode = 1
    } catch (e) {
      console.error(e.code || (e instanceof SyntaxError ? 'Invalid JSON' : e.message))
      process.exitCode = 2
    }
  }
}
