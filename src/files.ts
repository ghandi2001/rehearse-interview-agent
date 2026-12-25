import { fa } from '@/i18n/fa'
export async function readDocument(file: File) {
  if (file.size > 10 * 1024 * 1024) throw Error(fa.errors.large)
  let text = ''
  if (/\.txt$/i.test(file.name)) text = await file.text()
  else if (/\.pdf$/i.test(file.name)) {
    const pdf = await import('pdfjs-dist')
    pdf.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
    const task = pdf.getDocument({ data: await file.arrayBuffer(), useSystemFonts: true })
    try {
      const doc = await task.promise
      for (let page = 1; page <= doc.numPages && text.length <= 50000; page++) {
        const content = await (await doc.getPage(page)).getTextContent()
        text += pdfPageText(content.items) + '\n'
      }
    } catch {
      throw Error(fa.errors.pdf)
    } finally {
      await task.destroy()
    }
  } else throw Error(fa.errors.type)
  if (!text.trim()) throw Error(fa.errors.empty)
  if (text.trim().length > 50000) throw Error(fa.errors.long)
  return text.trim()
}

export function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// A PDF can store separate words in visual order. Preserve the text within
// each run and the order of consecutive Latin words on a Persian line.
type PdfRun = { str: string; dir: string; transform: number[]; hasEOL: boolean }
export function pdfPageText(items: (PdfRun | { type: string })[]) {
  const lines: string[] = []
  let line: PdfRun[] = []
  function flush() {
    if (!line.length) return
    if (line.some((r) => r.dir === 'rtl')) {
      line.sort((a, b) => a.transform[4] - b.transform[4])
      const groups: string[][] = []
      let latin = false
      for (const run of line) {
        if (!latin || run.dir !== 'ltr') groups.push([])
        groups.at(-1)!.push(run.str.trim())
        latin = run.dir === 'ltr'
      }
      lines.push(groups.reverse().flat().join(' '))
    } else lines.push(line.map((r) => r.str.trim()).join(' '))
    line = []
  }
  for (const item of items) {
    if (!('str' in item)) continue
    if (item.str.trim()) line.push(item)
    if (item.hasEOL) flush()
  }
  flush()
  return lines.join('\n')
}
