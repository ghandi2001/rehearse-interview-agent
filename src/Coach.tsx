import { questionById, type Question } from './agent/questionBank'
import { useState } from 'react'
import { Lightbulb } from 'lucide-react'
import type { Turn } from './agent'
import { coachVector } from './coachVector'
import { Button } from '@/components/ui/button'
import { Alert, AlertDescription } from '@/components/ui/alert'

export function Coach({ turn, catalog }: { turn: Turn; catalog?: Question[] }) {
  const [hint, setHint] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState(false)
  async function showHint() {
    if (hint) {
      setHint('')
      return
    }
    if (turn.questionId) {
      setHint(questionById(turn.questionId, catalog)!.hint_fa)
      return
    }
    setPending(true)
    setError(false)
    try {
      const response = await fetch('/api/coach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(coachVector(turn)),
        signal: AbortSignal.timeout(5000),
      })
      if (!response.ok) throw Error()
      setHint((await response.json()).hint)
    } catch {
      setError(true)
    } finally {
      setPending(false)
    }
  }
  return (
    <div>
      <Button variant="outline" aria-expanded={!!hint} disabled={pending} onClick={showHint}>
        <Lightbulb />
        {pending ? 'در حال دریافت…' : hint ? 'پنهان کردن راهنما' : 'دریافت راهنما'}
      </Button>
      <div aria-live="polite">
        {(hint || error) && (
          <Alert className="mt-3 bg-secondary" role="status">
            <AlertDescription className="leading-7 text-neutral-200">
              {error ? 'راهنما فعلاً در دسترس نیست. می‌توانید به سؤال پاسخ دهید.' : hint}
            </AlertDescription>
          </Alert>
        )}
      </div>
    </div>
  )
}
