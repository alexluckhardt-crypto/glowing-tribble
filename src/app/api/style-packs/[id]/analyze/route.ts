import { NextRequest, NextResponse } from 'next/server'

export const maxDuration = 300

const GEMINI_MODELS = [
  'gemini-2.5-flash',
  'gemini-2.0-flash',
  'gemini-2.0-flash-lite',
  'gemini-1.5-pro',
  'gemini-1.5-flash-latest',
]

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  try {
    const body = await req.json()
    // Supports both old (videoUrls) and new (packName/description) call signatures
    const { videoUrls, packName, packDescription, videoCount, merge } = body

    const { createClient } = await import('@/lib/supabase/server')
    const supabase = createClient()

    const geminiKey = process.env.GEMINI_API_KEY
    const anthropicKey = process.env.ANTHROPIC_API_KEY

    const { data: existingPack } = await supabase
      .from('style_packs').select('*').eq('id', id).single()

    const name = packName || existingPack?.name || 'Style Pack'
    const description = packDescription || existingPack?.description || ''

    await supabase.from('style_packs').update({ status: 'analyzing' }).eq('id', id)

    const newAnalyses: any[] = []

    // Try to analyze any provided video URLs with Gemini
    if (geminiKey && videoUrls?.length) {
      for (const url of videoUrls.slice(0, 3)) {
        try {
          const videoRes = await fetch(url)
          if (!videoRes.ok) continue

          const videoBuffer = Buffer.from(await videoRes.arrayBuffer())
          if (videoBuffer.length < 1000) continue

          const mimeType = url.toLowerCase().includes('.mov') ? 'video/quicktime' : 'video/mp4'

          // Upload to Gemini Files API
          const initRes = await fetch(
            `https://generativelanguage.googleapis.com/upload/v1beta/files?key=${geminiKey}`,
            {
              method: 'POST',
              headers: {
                'X-Goog-Upload-Protocol': 'resumable',
                'X-Goog-Upload-Command': 'start',
                'X-Goog-Upload-Header-Content-Length': videoBuffer.length.toString(),
                'X-Goog-Upload-Header-Content-Type': mimeType,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({ file: { display_name: `style_${Date.now()}` } }),
            }
          )
          if (!initRes.ok) continue

          const uploadUrl = initRes.headers.get('x-goog-upload-url')
          if (!uploadUrl) continue

          const uploadRes = await fetch(uploadUrl, {
            method: 'POST',
            headers: {
              'X-Goog-Upload-Command': 'upload, finalize',
              'X-Goog-Upload-Offset': '0',
              'Content-Type': mimeType,
            },
            body: videoBuffer,
          })
          if (!uploadRes.ok) continue

          const uploadData = await uploadRes.json()
          const fileUri = uploadData.file?.uri
          if (!fileUri) continue

          // Wait for file to be ready
          let ready = false
          for (let attempt = 0; attempt < 20; attempt++) {
            await new Promise(r => setTimeout(r, 3000))
            const statusRes = await fetch(
              `https://generativelanguage.googleapis.com/v1beta/files/${fileUri.split('/').pop()}?key=${geminiKey}`
            )
            if (statusRes.ok) {
              const statusData = await statusRes.json()
              if (statusData.state === 'ACTIVE') { ready = true; break }
            }
          }
          if (!ready) continue

          // Try each model until one works
          for (const model of GEMINI_MODELS) {
            const analyzeRes = await fetch(
              `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiKey}`,
              {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  contents: [{
                    parts: [
                      { file_data: { mime_type: mimeType, file_uri: fileUri } },
                      { text: `Analyze this TikTok video's editing style for a style pack called "${name}". Return JSON with: editingRhythm, avgClipDuration, transitionStyle, musicTempo, captionStyle, hookStyle, colorGrading, cameraStyle, salesIntensity (1-5), keyTechniques (array), targetEmotion, summary. JSON only.` }
                    ]
                  }],
                  generationConfig: { temperature: 0.3, maxOutputTokens: 800 },
                }),
              }
            )

            if (analyzeRes.status === 404) continue
            if (!analyzeRes.ok) continue

            const analyzeData = await analyzeRes.json()
            const text = analyzeData.candidates?.[0]?.content?.parts?.[0]?.text || ''
            try {
              const parsed = JSON.parse(text.replace(/```json|```/g, '').trim())
              newAnalyses.push(parsed)
            } catch {}
            break
          }
        } catch {}
      }
    }

    // Build final style data — use Gemini results if available, otherwise Claude
    let styleData: any

    if (newAnalyses.length > 0) {
      // Merge Gemini analyses
      styleData = newAnalyses[0]
      if (newAnalyses.length > 1 && anthropicKey) {
        try {
          const mergeRes = await fetch('https://api.anthropic.com/v1/messages', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-api-key': anthropicKey, 'anthropic-version': '2023-06-01' },
            body: JSON.stringify({
              model: 'claude-sonnet-4-5-20251101',
              max_tokens: 800,
              messages: [{ role: 'user', content: `Merge these style analyses into one: ${JSON.stringify(newAnalyses)}. Return JSON only.` }],
            }),
          })
          if (mergeRes.ok) {
            const mergeData = await mergeRes.json()
            const text = mergeData.content?.[0]?.text || ''
            styleData = JSON.parse(text.replace(/```json|```/g, '').trim())
          }
        } catch {}
      }
    } else if (anthropicKey) {
      // No video analysis available — use Claude to infer from name/description
      try {
        const claudeRes = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-api-key': anthropicKey, 'anthropic-version': '2023-06-01' },
          body: JSON.stringify({
            model: 'claude-sonnet-4-5-20251101',
            max_tokens: 800,
            messages: [{
              role: 'user',
              content: `You are a TikTok editor expert. Generate style DNA for a style pack named "${name}" described as "${description}". Return JSON with: editingRhythm, avgClipDuration, transitionStyle, musicTempo, captionStyle, hookStyle, colorGrading, cameraStyle, salesIntensity (1-5), keyTechniques (array of 3), targetEmotion, summary. JSON only.`
            }],
          }),
        })
        if (claudeRes.ok) {
          const claudeData = await claudeRes.json()
          const text = claudeData.content?.[0]?.text || ''
          styleData = JSON.parse(text.replace(/```json|```/g, '').trim())
        }
      } catch {}
    }

    // Final fallback
    if (!styleData) {
      const isEnergetic = (name + description).toLowerCase().match(/fast|energy|aggressive|hype|bold|intense/)
      styleData = {
        editingRhythm: isEnergetic ? 'fast' : 'medium',
        avgClipDuration: isEnergetic ? 1.5 : 2.5,
        transitionStyle: isEnergetic ? 'cuts' : 'mixed',
        musicTempo: isEnergetic ? 'high-energy' : 'mid-tempo',
        captionStyle: 'bold-overlay',
        hookStyle: isEnergetic ? 'shock' : 'question',
        colorGrading: isEnergetic ? 'vibrant' : 'natural',
        cameraStyle: 'mixed',
        salesIntensity: isEnergetic ? 4 : 3,
        keyTechniques: ['quick cuts', 'text overlays', 'product close-ups'],
        targetEmotion: isEnergetic ? 'excitement' : 'trust',
        summary: `${name} style pack for TikTok Shop. ${description || 'Optimized for product conversions.'}`
      }
    }

    styleData.total_videos_analyzed = newAnalyses.length
    styleData.analyzed_at = new Date().toISOString()

    await supabase.from('style_packs').update({
      status: 'analyzed',
      style_data: styleData,
      example_count: videoUrls?.length || videoCount || 0,
    }).eq('id', id)

    return NextResponse.json({ success: true, styleData, videosAnalyzed: newAnalyses.length })

  } catch (err: any) {
    try {
      const { createClient } = await import('@/lib/supabase/server')
      const supabase = createClient()
      await supabase.from('style_packs').update({ status: 'error' }).eq('id', id)
    } catch {}
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
