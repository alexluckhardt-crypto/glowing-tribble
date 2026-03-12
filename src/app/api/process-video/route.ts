import { NextRequest } from 'next/server'
import { transcribeVideo, mockTranscript } from '@/services/ai/whisperTranscriber'
import { generateEditPlansFromTranscript, mockEditPlans } from '@/services/ai/transcriptEditPlanner'
import { buildCreatomateRender, submitCreatomateRender, pollCreatomateRender } from '@/services/video/creatomate'
import { getStylePack } from '@/lib/stylePacks'

export const maxDuration = 300
export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  const encoder = new TextEncoder()

  const stream = new ReadableStream({
    async start(controller) {
      function send(step: number, message: string, done = false, payload: any = null) {
        try {
          controller.enqueue(encoder.encode(JSON.stringify({ step, message, done, payload }) + '\n'))
        } catch {}
      }

      try {
        const formData = await req.formData()
        const videoUrl = formData.get('videoUrl') as string | null
        const productName = formData.get('productName') as string || 'Product'
        const productNotes = formData.get('productNotes') as string || ''
        const stylePackId = formData.get('stylePackId') as string || 'max_conversion'
        const salesIntensity = parseInt(formData.get('salesIntensity') as string || '3')
        const variantKey = (formData.get('variantKey') as string || 'A') as 'A' | 'B' | 'C' | 'D'
        const musicUrl = formData.get('musicUrl') as string || null
        const customMusicUrl = formData.get('customMusicUrl') as string || null

        if (!videoUrl) {
          send(-1, 'No video URL — upload failed. Check Supabase env vars in Vercel.', true)
          controller.close()
          return
        }

        // Get hardwired style pack config
        const stylePackConfig = getStylePack(stylePackId)
        const openaiKey = process.env.OPENAI_API_KEY
        const anthropicKey = process.env.ANTHROPIC_API_KEY

        // ── Step 1: Transcribe with Whisper ──────────────────────────────────
        send(0, '🎙️ Transcribing audio with Whisper...')
        let transcript

        if (openaiKey) {
          try {
            transcript = await Promise.race([
              transcribeVideo(videoUrl, openaiKey),
              new Promise<never>((_, reject) =>
                setTimeout(() => reject(new Error('TIMEOUT')), 120000)
              ),
            ])
            send(1, `✅ Transcribed ${transcript.segments.length} segments — found ${transcript.segments.filter((s: any) => s.isDemoMoment).length} demo moments to protect`)
          } catch (err: any) {
            const reason = err.message?.includes('TIMEOUT') ? 'timed out' : err.message?.slice(0, 80)
            send(1, `⚠️ Whisper ${reason} — using mock transcript`)
            transcript = mockTranscript(productName)
          }
        } else {
          send(1, '⚠️ No OPENAI_API_KEY — using mock transcript')
          transcript = mockTranscript(productName)
        }

        // ── Step 1b: Auto-score hook ──────────────────────────────────────────
        let hookScore = null
        if (anthropicKey && transcript.segments.length > 0) {
          try {
            let hookSeconds = 0
            const hookSegs = transcript.segments.filter((s: any) => {
              if (hookSeconds > 10) return false
              hookSeconds = s.end
              return true
            })
            const hookText = hookSegs.map((s: any) => s.text).join(' ').trim()
            const hookRes = await fetch('https://api.anthropic.com/v1/messages', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'x-api-key': anthropicKey, 'anthropic-version': '2023-06-01' },
              body: JSON.stringify({
                model: 'claude-haiku-4-5-20251001',
                max_tokens: 800,
                messages: [{ role: 'user', content: `Score this TikTok hook for product "${productName}": "${hookText}"\n\nReturn ONLY JSON:\n{"score":7,"grade":"B+","verdict":"one sentence","strengths":["x"],"weaknesses":["x"],"rewrites":[{"style":"Bold Claim","text":"rewrite","why":"why"}]}` }],
              }),
            })
            const hookData = await hookRes.json()
            const raw = hookData.content?.[0]?.text || ''
            hookScore = JSON.parse(raw.replace(/```json|```/g, '').trim())
          } catch { /* non-critical */ }
        }

        // ── Step 2: Generate edit plans using style pack rules ────────────────
        send(2, `✍️ Applying ${stylePackConfig.name} style — removing silence (>${stylePackConfig.maxSilenceGap * 1000}ms)${stylePackConfig.removeFiller ? ', filler words' : ''}${stylePackConfig.removeRepeats ? ', repeat sentences' : ''}...`)
        let allVariants

        try {
          allVariants = await generateEditPlansFromTranscript(
            transcript, stylePackConfig, productName, productNotes, salesIntensity
          )
          send(2, `✅ Edit plan ready — ${allVariants.A.totalDurationSeconds}s output · ${allVariants.A.cuts.length} cuts`)
        } catch (err: any) {
          send(2, `⚠️ Edit plan error — using fallback`)
          allVariants = mockEditPlans(transcript, productName, stylePackConfig)
        }

        const variant = allVariants[variantKey]

        // ── Step 3: Creatomate render ─────────────────────────────────────────
        let renderResult: { url?: string; error?: string; rendered: boolean } = {
          rendered: false,
          error: 'Add CREATOMATE_API_KEY to Vercel env vars to enable video rendering',
        }

        if (process.env.CREATOMATE_API_KEY) {
          try {
            send(3, '🎬 Rendering video...')
            const renderPayload = buildCreatomateRender(
              videoUrl, variant.cuts, variant.captions,
              variant.hookText, variant.ctaText, productName,
              { musicUrl: stylePackConfig.addMusic ? musicUrl : null, customMusicUrl }
            )
            const renderId = await submitCreatomateRender(renderPayload)
            const result = await pollCreatomateRender(renderId)
            renderResult = { rendered: result.status === 'succeeded', url: result.url, error: result.error }
          } catch (err: any) {
            renderResult = { rendered: false, error: `Render failed: ${err.message}` }
          }
        } else {
          send(3, '⚠️ Skipping render — no CREATOMATE_API_KEY')
        }

        send(4, '✅ Done!', true, {
          success: true,
          transcript,
          hookScore,
          variants: allVariants,
          selectedVariant: { key: variantKey, ...variant },
          render: renderResult,
        })

      } catch (err: any) {
        send(-1, `Error: ${err.message}`, true)
      } finally {
        try { controller.close() } catch {}
      }
    }
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-cache, no-store',
      'X-Accel-Buffering': 'no',
    },
  })
}
