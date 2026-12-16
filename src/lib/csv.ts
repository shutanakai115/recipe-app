export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  let started = false
  const source = text.replaceAll('\uFEFF', '')
  const endField = () => {
    row.push(field)
    field = ''
    started = false
  }
  for (let i = 0; i < source.length; i++) {
    const char = source[i]!
    if (quoted) {
      if (char !== '"') field += char
      else if (source[i + 1] === '"') {
        field += '"'
        i++
      } else quoted = false
    } else if (char === '"' && !started) {
      quoted = true
      started = true
    } else if (char === ',') endField()
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && source[i + 1] === '\n') i++
      endField()
      rows.push(row)
      row = []
    } else {
      field += char
      started = true
    }
  }
  if (started || row.length > 0) {
    endField()
    rows.push(row)
  }
  return rows
}
