import {useState} from 'react'
import {Lightbulb} from 'lucide-react'
import type {Turn} from './agent'
import {coachVector} from './coachVector'

export function Coach({turn}:{turn:Turn}) {
  const [hint,setHint]=useState('')
  const [pending,setPending]=useState(false)
  const [error,setError]=useState(false)
  async function showHint(){
    if (hint) { setHint(''); return }
    setPending(true)
    setError(false)
    try {
      const response=await fetch('/api/coach',{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify(coachVector(turn)),signal:AbortSignal.timeout(5000)
      })
      if (!response.ok) throw Error()
      setHint((await response.json()).hint)
    } catch {setError(true)}
    finally {setPending(false)}
  }
  return <div style={{marginTop:14}}>
    <button className="link" aria-expanded={!!hint} disabled={pending} onClick={showHint}>
      <Lightbulb size={16}/>{pending?'Finding a hint…':hint?'Hide hint':'Get a hint'}
    </button>
    <div aria-live="polite">
      {hint&&<p className="tip" style={{marginTop:10}}>{hint}</p>}
      {error&&<p>Hints are unavailable. You can still answer the question.</p>}
    </div>
  </div>
}
