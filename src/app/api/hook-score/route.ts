import { NextRequest, NextResponse } from 'next/server'

export const maxDuration = 60

export async function POST(req: NextRequest) {
  const { hookText, productName, platform = 'TikTok' } = await req.json()
  if (!hookText?.trim()) return NextResponse.json({ error: 'No hook text' }, { status: 400 })

  const apiKey = process.env.ANTHROPIC_API_KEY
  if (!apiKey) return NextResponse.json(mockHookScore(hookText), { status: 200 })

  const prompt = `You are the world's best TikTok Shop copywriter. A creator has written an opening hook for their product video.

Product: ${productName || 'a product'}
Platform: ${platform}
Hook: "${hookText}"

Score this hook and rewrite it 3 ways. Be brutally honest and specific.

Return ONLY valid JSON, no markdown:
{
  "score": 7,
  "grade": "B+",
  "verdict": "One punchy sentence verdict on the hook",
  "breakdown": {
    "scrollStop": { "score": 8, "label": "Scroll-Stop Power", "note": "specific reason why it does/doesn't stop scrolling" },
    "curiosityGap": { "score": 6, "label": "Curiosity Gap", "note": "specific reason why it does/doesn't create curiosity" },
    "retentionRisk": { "score": 7, "label": "Retention Pull", "note": "specific reason why viewers will/won't keep watching" },
    "authenticity": { "score": 9, "label": "Authenticity", "note": "specific reason why it feels real or salesy" }
  },
  "weaknesses": ["specific weakness 1", "specific weakness 2"],
  "strengths": ["specific strength 1"],
  "rewrites": [
    { "style": "Bold Claim", "text": "rewritten hook version 1", "why": "why this version works better" },
    { "style": "Curiosity Gap", "text": "rewritten hook version 2", "why": "why this version works better" },
    { "style": "Pain Point", "text": "rewritten hook version 3", "why": "why this version works better" }
  ]
}`

  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({
        model: 'claude-sonnet-4-5-20251101',
        max_tokens: 1200,
        messages: [{ role: 'user', content: prompt }],
      }),
    })
    const data = await res.json()
    const raw = data.content?.[0]?.text || ''
    const json = raw.replace(/```json|```/g, '').trim()
    return NextResponse.json(JSON.parse(json))
  } catch (err) {
    return NextResponse.json(mockHookScore(hookText))
  }
}

function mockHookScore(hookText: string) {
  const words = hookText.split(' ').length
  const hasQuestion = hookText.includes('?')
  const hasNumbers = /\d/.test(hookText)
  const score = Math.min(9, Math.max(4, 5 + (hasQuestion ? 1 : 0) + (hasNumbers ? 1 : 0) + (words < 10 ? 1 : 0)))
  return {
    score,
    grade: score >= 9 ? 'A+' : score >= 8 ? 'A' : score >= 7 ? 'B+' : score >= 6 ? 'B' : 'C+',
    verdict: score >= 7 ? 'Solid hook with room to sharpen the curiosity gap.' : 'Too generic — viewers will scroll past before the second word.',
    breakdown: {
      scrollStop: { score: score - 1, label: 'Scroll-Stop Power', note: 'Needs a stronger visual or emotional trigger in the first 3 words' },
      curiosityGap: { score: score, label: 'Curiosity Gap', note: hasQuestion ? 'The question format creates tension' : 'No open loop — tell less, tease more' },
      retentionRisk: { score: score + 1, label: 'Retention Pull', note: 'Good forward momentum but the payoff needs to be set up earlier' },
      authenticity: { score: 8, label: 'Authenticity', note: 'Feels natural, not scripted — this is a strength' },
    },
    weaknesses: [
      'Opens too slowly — TikTok viewers decide in 0.5 seconds',
      'No stakes established — why should they care?',
    ],
    strengths: ['Conversational tone that feels native to TikTok'],
    rewrites: [
      { style: 'Bold Claim', text: `I can't believe what ${hookText.split(' ').slice(-2).join(' ')} actually did to my skin`, why: 'Leads with the result, creates instant proof curiosity' },
      { style: 'Curiosity Gap', text: `Nobody talks about this but ${hookText.toLowerCase().replace(/i /g, 'you ')}`, why: 'The "nobody talks about" frame creates exclusivity and FOMO' },
      { style: 'Pain Point', text: `If you've tried everything and nothing works — watch this`, why: 'Speaks directly to frustration, qualifies the viewer immediately' },
    ],
  }
}
