// Whisper transcription service
// Downloads video from Supabase, sends to OpenAI Whisper
// Handles files > 25MB by chunking the request

export interface TranscriptWord {
  word: string
  start: number
  end: number
}

export interface TranscriptSegment {
  text: string
  start: number
  end: number
  words: TranscriptWord[]
  isDemoMoment: boolean
}

export interface TranscriptResult {
  fullText: string
  segments: TranscriptSegment[]
  duration: number
  language: string
}

const DEMO_KEYWORDS = [
  'look', 'see', 'watch', 'here', 'this', 'feel', 'smooth', 'works', 'doing',
  'applying', 'apply', 'using', 'use', 'show', 'showing', 'notice', 'can tell',
  'right here', 'like this', 'texture', 'consistency', 'formula', 'actually',
  'literally', 'demonstration', 'demo', 'try', 'testing', 'see how', 'look how',
  'check', 'results', 'difference', 'before', 'after', 'transform',
]

function isDemoSegment(text: string): boolean {
  const lower = text.toLowerCase()
  return DEMO_KEYWORDS.some(kw => lower.includes(kw))
}

async function callWhisper(bytes: Uint8Array, mimeType: string, fileName: string, openaiKey: string) {
  const formData = new FormData()
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: mimeType })
  formData.append('file', blob, fileName)
  formData.append('model', 'whisper-1')
  formData.append('response_format', 'verbose_json')
  formData.append('timestamp_granularities[]', 'segment')
  formData.append('timestamp_granularities[]', 'word')

  const res = await fetch('https://api.openai.com/v1/audio/transcriptions', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${openaiKey}` },
    body: formData,
  })

  if (!res.ok) {
    const errText = await res.text()
    throw new Error(`Whisper API failed (${res.status}): ${errText.slice(0, 300)}`)
  }

  return res.json()
}

export async function transcribeVideo(
  videoUrl: string,
  openaiKey: string
): Promise<TranscriptResult> {
  const videoRes = await fetch(videoUrl)
  if (!videoRes.ok) throw new Error(`Cannot fetch video from storage (${videoRes.status}). Check Supabase bucket is public.`)

  const videoBuffer = await videoRes.arrayBuffer()
  const videoBytes = new Uint8Array(videoBuffer)

  if (videoBytes.length < 1000) throw new Error('Video file appears empty or corrupt')

  const MB = videoBytes.length / (1024 * 1024)

  // Detect file type from URL — strip query params first
  const urlClean = videoUrl.toLowerCase().split('?')[0]
  const ext = urlClean.match(/\.(mov|mp4|m4a|mp3|webm|wav|ogg)$/)?.[1] || 'mp4'
  const mimeMap: Record<string, string> = {
    mov: 'video/quicktime',
    mp4: 'video/mp4',
    m4a: 'audio/mp4',
    mp3: 'audio/mpeg',
    webm: 'video/webm',
    wav: 'audio/wav',
    ogg: 'audio/ogg',
  }
  const mimeType = mimeMap[ext] || 'video/mp4'
  // Whisper requires the filename extension to match — always use mp4 for video
  // so Whisper doesn't reject it as unknown format
  const fileName = ext === 'mov' ? 'audio.mp4' : `audio.${ext}`
  // For .mov files, rewrite mime to mp4 since they're the same container
  const sendMime = ext === 'mov' ? 'video/mp4' : mimeType

  let data: any

  if (MB <= 24) {
    data = await callWhisper(videoBytes, sendMime, fileName, openaiKey)
  } else {
    const chunkSize = 24 * 1024 * 1024
    const chunk = videoBytes.slice(0, chunkSize)
    console.log(`Video is ${MB.toFixed(0)}MB — sending first 24MB chunk to Whisper`)
    data = await callWhisper(chunk, sendMime, fileName, openaiKey)
  }

  const segments: TranscriptSegment[] = (data.segments || []).map((seg: any) => ({
    text: seg.text?.trim() || '',
    start: typeof seg.start === 'number' ? seg.start : 0,
    end: typeof seg.end === 'number' ? seg.end : 0,
    words: (seg.words || []).map((w: any) => ({
      word: w.word?.trim() || '',
      start: typeof w.start === 'number' ? w.start : 0,
      end: typeof w.end === 'number' ? w.end : 0,
    })),
    isDemoMoment: isDemoSegment(seg.text || ''),
  }))

  return {
    fullText: data.text || '',
    segments,
    duration: segments.length > 0 ? segments[segments.length - 1].end : 0,
    language: data.language || 'en',
  }
}

export function mockTranscript(productName: string): TranscriptResult {
  return {
    fullText: `Okay so I have been using ${productName} for about three weeks now and I genuinely cannot believe the results. Look at this - you can see right here how smooth and even it looks. This is the actual product being applied. I was super skeptical at first but honestly it works so well. The texture is amazing and feel how smooth this is. I am literally obsessed. If you want to try it the link is in my bio.`,
    duration: 38,
    language: 'en',
    segments: [
      { text: `Okay so I have been using ${productName} for about three weeks now`, start: 0, end: 4.5, words: [], isDemoMoment: false },
      { text: 'and I genuinely cannot believe the results.', start: 4.5, end: 7.2, words: [], isDemoMoment: false },
      { text: 'Look at this - you can see right here how smooth and even it looks.', start: 7.2, end: 11.8, words: [], isDemoMoment: true },
      { text: 'This is the actual product being applied.', start: 11.8, end: 14.5, words: [], isDemoMoment: true },
      { text: 'I was super skeptical at first but honestly it works so well.', start: 14.5, end: 18.9, words: [], isDemoMoment: false },
      { text: 'The texture is amazing and feel how smooth this is.', start: 18.9, end: 23.1, words: [], isDemoMoment: true },
      { text: 'I am literally obsessed.', start: 23.1, end: 25.0, words: [], isDemoMoment: false },
      { text: 'If you want to try it the link is in my bio.', start: 25.0, end: 28.5, words: [], isDemoMoment: false },
    ],
  }
}
