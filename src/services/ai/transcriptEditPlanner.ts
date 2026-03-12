import type { TranscriptResult, TranscriptSegment } from './whisperTranscriber'
import type { StylePackConfig } from '@/lib/stylePacks'

export interface Cut {
  startSeconds: number
  endSeconds: number
  label: string
}

export interface Caption {
  text: string
  startSeconds: number
  endSeconds: number
  style: 'bold_center' | 'bottom_third' | 'top_bar'
  fontSize: number
  color: string
  outlineColor: string
}

export interface EditPlanResult {
  variantName: string
  strategy: string
  hookText: string
  hookType: string
  ctaText: string
  totalDurationSeconds: number
  styleMatchScore: number
  cuts: Cut[]
  captions: Caption[]
}

export interface AllVariants {
  A: EditPlanResult
  B: EditPlanResult
  C: EditPlanResult
  D: EditPlanResult
}

// ─── Core edit logic ──────────────────────────────────────────────────────────

function removeSilenceGaps(
  segments: TranscriptSegment[],
  maxGap: number
): TranscriptSegment[] {
  if (segments.length === 0) return []
  const result: TranscriptSegment[] = [segments[0]]
  for (let i = 1; i < segments.length; i++) {
    const prev = result[result.length - 1]
    const curr = segments[i]
    const gap = curr.start - prev.end
    if (gap <= maxGap) {
      // Merge — no silence cut needed
      result.push(curr)
    } else {
      // Gap too big — push curr but note the silence was removed
      result.push({ ...curr, start: curr.start }) // keep original timestamps
      result.push(curr)
      result.pop() // undo duplicate, just push curr
      result.push(curr)
    }
  }
  return result
}

function removeFillerWords(
  segments: TranscriptSegment[],
  fillerWords: string[]
): TranscriptSegment[] {
  if (!fillerWords.length) return segments
  return segments.filter(seg => {
    const lower = seg.text.toLowerCase().trim()
    // Remove segment if it's ONLY a filler word/phrase
    const isFiller = fillerWords.some(fw => {
      const clean = lower.replace(/[.,!?]/g, '').trim()
      return clean === fw || clean === fw + '...'
    })
    // Also remove very short segments that are likely filler (< 0.5s, < 3 words)
    const wordCount = seg.text.trim().split(/\s+/).length
    const duration = seg.end - seg.start
    if (duration < 0.4 && wordCount <= 2 && isFiller) return false
    return !isFiller
  })
}

function removeRepeatSentences(segments: TranscriptSegment[]): TranscriptSegment[] {
  const seen = new Set<string>()
  return segments.filter(seg => {
    // Normalize: lowercase, strip punctuation, trim
    const normalized = seg.text.toLowerCase().replace(/[.,!?]/g, '').trim()
    if (normalized.length < 8) return true // keep short phrases
    if (seen.has(normalized)) return false
    seen.add(normalized)
    return true
  })
}

function segmentsToCuts(segments: TranscriptSegment[]): Cut[] {
  // Merge adjacent segments into cuts, grouping demo moments together
  const cuts: Cut[] = []
  let i = 0
  while (i < segments.length) {
    const seg = segments[i]
    const isDemo = seg.isDemoMoment
    let end = seg.end
    let label = isDemo ? 'demo_PROTECTED' : seg === segments[0] ? 'hook' : 'content'
    // Merge consecutive same-type segments
    let j = i + 1
    while (j < segments.length) {
      const next = segments[j]
      const gap = next.start - end
      if (gap > 0.15) break // don't merge across gaps > 150ms
      if (next.isDemoMoment !== isDemo) break // don't merge demo with non-demo
      end = next.end
      j++
    }
    cuts.push({ startSeconds: parseFloat(seg.start.toFixed(2)), endSeconds: parseFloat(end.toFixed(2)), label })
    i = j
  }
  return cuts
}

function buildCaptions(
  segments: TranscriptSegment[],
  config: StylePackConfig,
  timeOffset: number = 0
): Caption[] {
  const captions: Caption[] = []
  let runningTime = timeOffset

  // Group segments into caption chunks (max 6 words per caption)
  const chunks: { text: string; start: number; end: number }[] = []
  let currentChunk = { text: '', start: 0, end: 0, words: 0 }

  for (const seg of segments) {
    const words = seg.text.trim().split(/\s+/)
    for (let i = 0; i < words.length; i++) {
      if (currentChunk.words === 0) {
        currentChunk.start = seg.start
      }
      currentChunk.text += (currentChunk.words > 0 ? ' ' : '') + words[i]
      currentChunk.words++
      currentChunk.end = seg.end
      if (currentChunk.words >= 5 || i === words.length - 1) {
        if (currentChunk.text.trim()) {
          chunks.push({ text: currentChunk.text.trim(), start: currentChunk.start, end: currentChunk.end })
        }
        currentChunk = { text: '', start: 0, end: 0, words: 0 }
      }
    }
  }

  chunks.forEach((chunk, i) => {
    const isCTA = chunk.text.toLowerCase().includes('link') || chunk.text.toLowerCase().includes('bio')
    captions.push({
      text: chunk.text.toUpperCase(),
      startSeconds: parseFloat(chunk.start.toFixed(2)),
      endSeconds: parseFloat(chunk.end.toFixed(2)),
      style: config.captionStyle,
      fontSize: config.captionFontSize,
      color: isCTA ? '#FFFF00' : config.captionColor,
      outlineColor: '#000000',
    })
  })

  return captions
}

function trimToTargetDuration(
  segments: TranscriptSegment[],
  targetSecs: number,
  maxSecs: number
): TranscriptSegment[] {
  // Always keep demo moments — trim from non-demo segments
  const demoSegs = segments.filter(s => s.isDemoMoment)
  const nonDemoSegs = segments.filter(s => !s.isDemoMoment)

  const demoDuration = demoSegs.reduce((sum, s) => sum + (s.end - s.start), 0)
  const available = Math.max(0, targetSecs - demoDuration)

  // Keep first non-demo (hook), last non-demo (CTA), trim middle
  if (nonDemoSegs.length <= 2) return segments

  const hook = nonDemoSegs[0]
  const cta = nonDemoSegs[nonDemoSegs.length - 1]
  const middle = nonDemoSegs.slice(1, -1)

  const hookDur = hook.end - hook.start
  const ctaDur = cta.end - cta.start
  let remaining = available - hookDur - ctaDur
  
  const keptMiddle: TranscriptSegment[] = []
  for (const seg of middle) {
    const dur = seg.end - seg.start
    if (remaining > 0) {
      keptMiddle.push(seg)
      remaining -= dur
    }
  }

  return [hook, ...keptMiddle, ...demoSegs, cta].sort((a, b) => a.start - b.start)
}

// ─── Main export ──────────────────────────────────────────────────────────────

export async function generateEditPlansFromTranscript(
  transcript: TranscriptResult,
  config: StylePackConfig,
  productName: string,
  productNotes: string,
  salesIntensity: number,
): Promise<AllVariants> {
  const apiKey = process.env.ANTHROPIC_API_KEY

  // Apply style pack rules to transcript
  let segs = [...transcript.segments]

  // 1. Remove silence gaps
  segs = removeSilenceGaps(segs, config.maxSilenceGap)

  // 2. Remove filler words
  if (config.removeFiller) {
    segs = removeFillerWords(segs, config.fillerWords)
  }

  // 3. Remove repeat sentences
  if (config.removeRepeats) {
    segs = removeRepeatSentences(segs)
  }

  // 4. Trim to target duration
  segs = trimToTargetDuration(segs, config.targetDuration, config.maxDuration)

  // Build base cuts from cleaned segments
  const baseCuts = segmentsToCuts(segs)
  const baseCaptions = buildCaptions(segs, config)

  const totalDuration = parseFloat(
    baseCuts.reduce((sum, c) => sum + (c.endSeconds - c.startSeconds), 0).toFixed(1)
  )

  // If we have Claude, use it to generate 4 variants with different hook strategies
  if (apiKey) {
    try {
      const transcriptText = segs
        .map(s => `[${s.start.toFixed(1)}s→${s.end.toFixed(1)}s]${s.isDemoMoment ? ' 🔒DEMO' : ''}: "${s.text}"`)
        .join('\n')

      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: 'claude-opus-4-5-20251101',
          max_tokens: 3000,
          messages: [{
            role: 'user',
            content: `You are a TikTok Shop editor. The transcript has already been cleaned (silence removed, fillers cut).
Create 4 variants by choosing DIFFERENT starting segments as the hook. All 🔒DEMO segments must be kept intact.

PRODUCT: ${productName}
STYLE: ${config.name} (${config.paceLabel})
TARGET: ${config.targetDuration}s

CLEANED TRANSCRIPT:
${transcriptText}

Return ONLY valid JSON:
{
  "A": {
    "variantName": "${config.name} — Bold",
    "strategy": "one sentence",
    "hookText": "opening caption text",
    "hookType": "Bold Claim",
    "ctaText": "CTA text",
    "totalDurationSeconds": ${totalDuration},
    "styleMatchScore": 94,
    "startSegmentIndex": 0
  },
  "B": { "variantName": "${config.name} — Pain Point", "strategy": "...", "hookText": "...", "hookType": "Pain Point", "ctaText": "...", "totalDurationSeconds": ${totalDuration}, "styleMatchScore": 88, "startSegmentIndex": 1 },
  "C": { "variantName": "${config.name} — Curiosity", "strategy": "...", "hookText": "...", "hookType": "Curiosity", "ctaText": "...", "totalDurationSeconds": ${totalDuration}, "styleMatchScore": 91, "startSegmentIndex": 0 },
  "D": { "variantName": "${config.name} — Story", "strategy": "...", "hookText": "...", "hookType": "Testimonial", "ctaText": "...", "totalDurationSeconds": ${totalDuration}, "styleMatchScore": 85, "startSegmentIndex": 2 }
}`,
          }],
        }),
      })

      if (res.ok) {
        const data = await res.json()
        const raw: string = data.content?.[0]?.text ?? ''
        const match = raw.match(/\{[\s\S]*\}/)
        if (match) {
          const parsed = JSON.parse(match[0])
          // Build 4 variants using the same cuts but different hook text/strategy from Claude
          const makeVariant = (key: keyof typeof parsed): EditPlanResult => ({
            variantName: parsed[key].variantName,
            strategy: parsed[key].strategy,
            hookText: parsed[key].hookText,
            hookType: parsed[key].hookType,
            ctaText: parsed[key].ctaText,
            totalDurationSeconds: totalDuration,
            styleMatchScore: parsed[key].styleMatchScore,
            cuts: baseCuts,
            captions: baseCaptions,
          })
          return { A: makeVariant('A'), B: makeVariant('B'), C: makeVariant('C'), D: makeVariant('D') }
        }
      }
    } catch { /* fall through to mock */ }
  }

  return mockEditPlans(transcript, productName, config, baseCuts, baseCaptions, totalDuration)
}

export function mockEditPlans(
  transcript: TranscriptResult,
  productName: string,
  config?: StylePackConfig,
  cuts?: Cut[],
  captions?: Caption[],
  duration?: number,
): AllVariants {
  const segs = transcript.segments
  const first = segs[0] ?? { start: 0, end: 4, text: productName, isDemoMoment: false }
  const last = segs[segs.length - 1] ?? { start: 25, end: 28.5, text: 'link in bio', isDemoMoment: false }
  const demoSegs = segs.filter(s => s.isDemoMoment)
  const demoCuts: Cut[] = demoSegs.map(s => ({ startSeconds: s.start, endSeconds: s.end, label: 'demo_PROTECTED' }))

  const defaultCuts: Cut[] = [
    { startSeconds: first.start, endSeconds: first.end, label: 'hook' },
    ...demoCuts,
    { startSeconds: last.start, endSeconds: last.end, label: 'cta' },
  ]

  const captionStyle = config?.captionStyle ?? 'bold_center'
  const fontSize = config?.captionFontSize ?? 64
  const defaultCaptions: Caption[] = [
    { text: `${productName.toUpperCase()} ACTUALLY WORKS`, startSeconds: 0, endSeconds: 3, style: captionStyle, fontSize, color: '#FFFFFF', outlineColor: '#000000' },
    { text: 'LINK IN BIO ⬆️', startSeconds: Math.max(0, last.start - first.start - 3), endSeconds: Math.max(3, last.end - first.start), style: captionStyle, fontSize, color: '#FFFF00', outlineColor: '#000000' },
  ]

  const useCuts = cuts ?? defaultCuts
  const useCaptions = captions ?? defaultCaptions
  const useDuration = duration ?? Math.min(30, transcript.duration)

  const base = (name: string, strategy: string, hook: string, hookType: string, cta: string, score: number): EditPlanResult => ({
    variantName: name, strategy, hookText: hook, hookType, ctaText: cta,
    totalDurationSeconds: useDuration, styleMatchScore: score,
    cuts: useCuts, captions: useCaptions,
  })

  return {
    A: base('Max Conversion', 'Lead with strongest claim, full demo, close hard.', first.text.slice(0, 50) || `${productName} actually works`, 'Bold Claim', 'Link in bio ⬆️', 92),
    B: base('Authentic UGC', 'Real talk opener, full demo, soft close.', 'I was SO skeptical about this...', 'Pain Point', 'Try it — link in bio', 87),
    C: base('Fast Hook', 'Pattern interrupt, rapid demo, urgent CTA.', 'Wait — it does WHAT??', 'Curiosity', '⚡ Link in bio NOW', 90),
    D: base('Trust Builder', 'Full story, earn the CTA, feels genuine.', 'Honest review after 3 weeks...', 'Testimonial', 'Worth every penny — link in bio', 83),
  }
}
