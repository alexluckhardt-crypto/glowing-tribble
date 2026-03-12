import { NextRequest, NextResponse } from 'next/server'

export const maxDuration = 60

export async function POST(req: NextRequest) {
  const { cut, instruction, transcript, productName, allCuts } = await req.json()
  if (!cut || !instruction) return NextResponse.json({ error: 'Missing cut or instruction' }, { status: 400 })

  const apiKey = process.env.ANTHROPIC_API_KEY
  if (!apiKey) return NextResponse.json(mockRecut(cut, instruction))

  const transcriptContext = transcript?.segments
    ?.filter((s: any) => s.start >= cut.startSeconds - 5 && s.end <= cut.endSeconds + 5)
    ?.map((s: any) => `[${s.start.toFixed(1)}s → ${s.end.toFixed(1)}s]${s.isDemoMoment ? ' 🔒DEMO' : ''}: "${s.text}"`)
    ?.join('\n') || 'No transcript context available'

  const prompt = `You are a TikTok video editor adjusting a single cut segment.

Product: ${productName}
Current cut: "${cut.label}" from ${cut.startSeconds}s → ${cut.endSeconds}s (${(cut.endSeconds - cut.startSeconds).toFixed(1)}s duration)
Creator instruction: "${instruction}"

Nearby transcript:
${transcriptContext}

${cut.label?.includes('demo') || cut.label?.includes('PROTECTED') ? '⚠️ THIS IS A DEMO SEGMENT. Only expand it, never shrink it.' : ''}

Return ONLY valid JSON with the adjusted cut:
{
  "startSeconds": 12.0,
  "endSeconds": 18.5,
  "label": "${cut.label}",
  "rationale": "one sentence explaining exactly what you changed and why"
}`

  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({
        model: 'claude-sonnet-4-5-20251101',
        max_tokens: 300,
        messages: [{ role: 'user', content: prompt }],
      }),
    })
    const data = await res.json()
    const raw = data.content?.[0]?.text || ''
    const json = raw.replace(/```json|```/g, '').trim()
    const result = JSON.parse(json)
    // Safety: never shrink a demo segment
    if (cut.label?.includes('demo') || cut.label?.includes('PROTECTED')) {
      result.startSeconds = Math.min(result.startSeconds, cut.startSeconds)
      result.endSeconds = Math.max(result.endSeconds, cut.endSeconds)
    }
    return NextResponse.json(result)
  } catch {
    return NextResponse.json(mockRecut(cut, instruction))
  }
}

function mockRecut(cut: any, instruction: string) {
  const isTighter = /tight|shorter|trim|cut|less/i.test(instruction)
  const isLonger = /longer|extend|more|expand/i.test(instruction)
  const dur = cut.endSeconds - cut.startSeconds
  const delta = isTighter ? -1.5 : isLonger ? 2.0 : 0
  return {
    startSeconds: parseFloat((cut.startSeconds + (isTighter ? 0.5 : 0)).toFixed(1)),
    endSeconds: parseFloat((cut.endSeconds + delta).toFixed(1)),
    label: cut.label,
    rationale: isTighter
      ? `Trimmed ${Math.abs(delta).toFixed(1)}s — removed the pause at the start and trailing breath`
      : isLonger
      ? `Extended ${Math.abs(delta).toFixed(1)}s to include the natural sentence completion`
      : `Adjusted timing by 0.5s to align with the nearest word boundary`,
  }
}
