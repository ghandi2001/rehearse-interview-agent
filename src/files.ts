export async function readDocument(file: File) {
  if (file.size > 10 * 1024 * 1024) throw Error('Choose a file under 10 MB.')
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
        for (const item of content.items) {
          if ('str' in item) text += item.str + (item.hasEOL ? '\n' : ' ')
        }
        text += '\n'
      }
    } catch {
      throw Error('Couldn’t open this PDF. Try pasting the text.')
    } finally {
      await task.destroy()
    }
  } else throw Error('Choose a PDF or TXT file.')
  if (!text.trim()) throw Error('No readable text found. Paste text or use a PDF with selectable text.')
  if (text.trim().length > 50000) throw Error('Paste a shorter excerpt of up to 50,000 characters.')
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
