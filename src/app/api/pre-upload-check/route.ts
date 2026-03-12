import { NextRequest, NextResponse } from 'next/server'

export const maxDuration = 60

export async function POST(req: NextRequest) {
  const { transcript, productName, duration } = await req.json()
  if (!transcript) return NextResponse.json({ error: 'No transcript' }, { status: 400 })

  const apiKey = process.env.ANTHROPIC_API_KEY
  if (!apiKey) return NextResponse.json(mockChecklist(productName, duration))

  const prompt = `You are a brutally honest TikTok Shop video editor reviewing raw footage before editing.

Product: ${productName}
Video duration: ${duration?.toFixed(0)}s
Full transcript:
${transcript}

Analyze this footage and give the creator a pre-edit report. Be specific with timestamps where possible. Be direct and actionable — not kind.

Return ONLY valid JSON:
{
  "overallScore": 72,
  "readyToEdit": true,
  "hookStrength": {
    "rating": "weak|ok|strong",
    "currentHook": "first line of their transcript",
    "issue": "specific problem with current opening",
    "suggestion": "start at Xs instead — here's why"
  },
  "demoQuality": {
    "rating": "weak|ok|strong",
    "timestamp": "Xs → Ys",
    "note": "what the demo does well or lacks"
  },
  "fillerWords": {
    "count": 8,
    "words": ["um", "uh", "like"],
    "worstMoment": "timestamp and quote of worst filler",
    "impact": "how much this hurts the video"
  },
  "pacing": {
    "rating": "too slow|good|too fast",
    "issue": "specific pacing problem",
    "fix": "specific fix"
  },
  "ctaStrength": {
    "rating": "missing|weak|strong",
    "found": "exact CTA text if found",
    "suggestion": "better CTA if needed"
  },
  "topIssues": [
    { "severity": "high|medium|low", "issue": "specific issue", "fix": "specific fix", "timestamp": "Xs optional" }
  ],
  "winningMoment": { "timestamp": "Xs → Ys", "why": "why this is the best part of the footage" }
}`

  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({
        model: 'claude-sonnet-4-5-20251101',
        max_tokens: 1500,
        messages: [{ role: 'user', content: prompt }],
      }),
    })
    const data = await res.json()
    const raw = data.content?.[0]?.text || ''
    const json = raw.replace(/```json|```/g, '').trim()
    return NextResponse.json(JSON.parse(json))
  } catch {
    return NextResponse.json(mockChecklist(productName, duration))
  }
}

function mockChecklist(productName: string, duration: number) {
  return {
    overallScore: 68,
    readyToEdit: true,
    hookStrength: {
      rating: 'ok',
      currentHook: 'Opening line of footage',
      issue: 'Hook takes 4 seconds to get interesting — TikTok viewers need a reason to stay in the first 0.5s',
      suggestion: 'Consider starting at ~7s where your energy spikes naturally',
    },
    demoQuality: {
      rating: 'strong',
      timestamp: '12s → 22s',
      note: `The ${productName} demo is clear and visually compelling — this is your best footage`,
    },
    fillerWords: {
      count: 6,
      words: ['um', 'like', 'you know'],
      worstMoment: '"um... you know, it\'s like really good" at ~15s',
      impact: 'Moderate — 6 filler words breaks the flow twice. Claude will cut around these.',
    },
    pacing: {
      rating: 'too slow',
      issue: 'First 8 seconds are setup with no visual payoff',
      fix: 'Lead with the reveal at ~14s, then cut back to setup context',
    },
    ctaStrength: {
      rating: 'weak',
      found: 'link in bio',
      suggestion: '"Link in bio — it\'s going fast" adds urgency without being pushy',
    },
    topIssues: [
      { severity: 'high', issue: 'Hook takes too long to land', fix: 'Start at 7s or open with result reveal', timestamp: '0s → 7s' },
      { severity: 'medium', issue: 'Filler words disrupt flow', fix: 'Cut pauses between filler words', timestamp: '15s' },
      { severity: 'low', issue: 'CTA lacks urgency', fix: 'Add scarcity signal to closing line' },
    ],
    winningMoment: {
      timestamp: '14s → 19s',
      why: `This is where you show ${productName} working — best visual proof in the footage`,
    },
  }
}
