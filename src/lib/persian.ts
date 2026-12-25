const number = new Intl.NumberFormat('fa-IR')
export const faNumber = (n: number) => number.format(n)

// Normalize a matching copy only. Never alter the user's résumé or transcript.
export function normalize(text: string) {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[يى]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[۰-۹٠-٩]/g, (digit) => String(digit.charCodeAt(0) & 15))
    .replace(/٪/g, '%')
    .replace(/٫/g, '.')
    .replace(/[\u0640\u064b-\u065f\u200e\u200f]/g, '')
    .replace(/[\u200c\u200d\t ]+/g, ' ')
    .trim()
}
