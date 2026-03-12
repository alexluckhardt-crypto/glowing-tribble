const CREATOMATE_API = 'https://api.creatomate.com/v1'

export const MUSIC_LIBRARY = [
  { id: 'none', label: 'No music — keep original audio', url: null },
  { id: 'hype1', label: 'High Energy Drop', url: 'https://cdn.creatomate.com/demo/music/energetic.mp3' },
  { id: 'chill1', label: 'Smooth Chill', url: 'https://cdn.creatomate.com/demo/music/chill.mp3' },
  { id: 'upbeat1', label: 'Upbeat Pop', url: 'https://cdn.creatomate.com/demo/music/upbeat.mp3' },
  { id: 'trust1', label: 'Warm & Trustworthy', url: 'https://cdn.creatomate.com/demo/music/warm.mp3' },
  { id: 'custom', label: 'Upload my own music', url: null },
]

export interface CreatomateRenderResult {
  renderId: string
  status: 'planned' | 'waiting' | 'transcoding' | 'succeeded' | 'failed'
  url?: string
  error?: string
}

export function buildCreatomateRender(
  videoUrl: string,
  cuts: Array<{ startSeconds: number; endSeconds: number; label: string }>,
  captions: Array<{ text: string; startSeconds: number; endSeconds: number; style: string; fontSize: number; color: string; outlineColor: string }>,
  hookText: string,
  ctaText: string,
  productName: string,
  editOptions: Record<string, any> = {}
) {
  const musicUrl = editOptions.musicUrl || editOptions.customMusicUrl || null
  const musicVolume = 0.12
  const voiceVolume = 1.0

  let currentTime = 0
  const elements: any[] = []

  // ── Video clips — clean hard cuts, no zoom, no shake ─────────────────────
  cuts.forEach((cut, i) => {
    const duration = Math.max(0.5, parseFloat((cut.endSeconds - cut.startSeconds).toFixed(2)))
    const isFirst = i === 0
    const isLast = i === cuts.length - 1

    const clip: any = {
      id: `clip_${i}`,
      type: 'video',
      track: 1,
      time: parseFloat(currentTime.toFixed(2)),
      duration,
      source: videoUrl,
      trim_start: parseFloat(cut.startSeconds.toFixed(2)),
      trim_duration: duration,
      volume: voiceVolume,
      // No zoom, no scale animations — clean cuts only
    }

    // Only fade in on very first clip and fade out on very last
    if (isFirst || isLast) {
      clip.animations = [{
        time: isFirst ? 'start' : 'end',
        duration: 0.15,
        transition: true,
        easing: 'linear',
        type: 'fade',
      }]
    }

    elements.push(clip)
    currentTime = parseFloat((currentTime + duration).toFixed(2))
  })

  const totalDuration = currentTime

  // ── Background music ──────────────────────────────────────────────────────
  if (musicUrl) {
    elements.push({
      id: 'bg_music',
      type: 'audio',
      track: 3,
      time: 0,
      duration: totalDuration,
      source: musicUrl,
      volume: musicVolume,
      animations: [
        { time: 'start', duration: 0.5, easing: 'linear', type: 'fade', fade: false },
        { time: 'end', duration: 1.0, easing: 'linear', type: 'fade', fade: true },
      ],
    })
  }

  // ── Captions — clean pop-in only, no scale weirdness ─────────────────────
  captions.forEach((cap, i) => {
    const duration = Math.max(0.5, parseFloat((cap.endSeconds - cap.startSeconds).toFixed(2)))
    const isCenter = cap.style === 'bold_center'
    const isTop = cap.style === 'top_bar'
    const yPos = isTop ? '10%' : isCenter ? '50%' : '82%'
    const isCTA = cap.text.toLowerCase().includes('link') || cap.text.toLowerCase().includes('bio')

    elements.push({
      id: `cap_${i}`,
      type: 'text',
      track: 2,
      time: parseFloat(cap.startSeconds.toFixed(2)),
      duration,
      text: cap.text,
      font_family: isCenter ? 'Montserrat' : 'Open Sans',
      font_weight: '800',
      font_size: `${Math.min(cap.fontSize || 52, 68) * 0.042}vmin`,
      fill_color: isCTA ? '#FFFF00' : (cap.color || '#FFFFFF'),
      stroke_color: cap.outlineColor || '#000000',
      stroke_width: '1.5vmin',
      width: '88%',
      x_alignment: '50%',
      y_alignment: yPos,
      shadow_color: 'rgba(0,0,0,0.9)',
      shadow_blur: '3px',
      shadow_x: '1px',
      shadow_y: '1px',
      // Simple fade in — no scale pop that looks weird
      animations: [
        { time: 'start', duration: 0.08, easing: 'linear', type: 'fade', fade: false },
        { time: 'end', duration: 0.08, easing: 'linear', type: 'fade', fade: true },
      ],
    })
  })

  return {
    source: {
      output_format: 'mp4',
      frame_rate: 30,
      width: 1080,
      height: 1920,
      elements,
    }
  }
}

export async function submitCreatomateRender(renderPayload: object): Promise<string> {
  const apiKey = process.env.CREATOMATE_API_KEY
  if (!apiKey) throw new Error('CREATOMATE_API_KEY not configured')

  const res = await fetch(`${CREATOMATE_API}/renders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
    body: JSON.stringify(renderPayload),
  })

  if (!res.ok) {
    const err = await res.text()
    throw new Error(`Creatomate render failed (${res.status}): ${err.slice(0, 300)}`)
  }

  const data = await res.json()
  const renderId = Array.isArray(data) ? data[0]?.id : data?.id
  if (!renderId) throw new Error('No render ID from Creatomate')
  return renderId
}

export async function pollCreatomateRender(renderId: string, maxWaitMs = 240000): Promise<CreatomateRenderResult> {
  const apiKey = process.env.CREATOMATE_API_KEY
  if (!apiKey) throw new Error('CREATOMATE_API_KEY not configured')

  const start = Date.now()
  while (Date.now() - start < maxWaitMs) {
    const res = await fetch(`${CREATOMATE_API}/renders/${renderId}`, {
      headers: { 'Authorization': `Bearer ${apiKey}` },
    })
    if (!res.ok) throw new Error(`Creatomate poll failed: ${res.status}`)

    const data = await res.json()
    if (data.status === 'succeeded') return { renderId, status: 'succeeded', url: data.url }
    if (data.status === 'failed') return { renderId, status: 'failed', error: data.error_message || 'Render failed' }

    await new Promise(r => setTimeout(r, 4000))
  }
  return { renderId, status: 'failed', error: `Timed out. Check Creatomate dashboard — render ID: ${renderId}` }
}

export async function getPublicVideoUrl(videoBuffer: Buffer, fileName: string, mimeType = 'video/mp4'): Promise<string> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (supabaseUrl && supabaseKey && supabaseUrl.startsWith('https://')) {
    try {
      const path = `uploads/${Date.now()}_${fileName.replace(/[^a-zA-Z0-9._-]/g, '_')}`
      const uploadRes = await fetch(`${supabaseUrl}/storage/v1/object/raw-footage/${path}`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${supabaseKey}`, 'Content-Type': mimeType, 'x-upsert': 'true' },
        body: new Uint8Array(videoBuffer),
      })
      if (uploadRes.ok) return `${supabaseUrl}/storage/v1/object/public/raw-footage/${path}`
    } catch {}
  }
  throw new Error('Could not upload video to storage')
}
