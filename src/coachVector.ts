// Keep the coordinate order stable. Bump the collection version when it changes.
const intents = ['general','match','requirement','learning','gap','action','obstacle','team','impact','vague']
const cues = [
  /python|java|typescript|react|docker|node\.js|git|aws|api|kubernetes|linux/i,
  /data|sql|excel|power bi|tableau|analytics|statistics|reporting/i,
  /figma|design|research|prototyp|usability|ux|wirefram/i,
  /customer|sales|marketing|support|negotiat|crm/i,
  /leadership|manag|collaborat|team|mentor|communication/i,
  /measurement|baseline|\d+%|measure|metric/i,
  /transfer|related|draw on/i,
  /decision|guided|priorit|deadline/i,
  /disagree|conflict|challenge/i
]

export function coachVector({kind,topic,question}: {kind:string;topic:string;question:string}) {
  const text = topic+' '+question
  return [...intents.map(intent=>intent===kind ? 2 : 0), ...cues.map(re=>Number(re.test(text)))]
}
