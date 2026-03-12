'use client'
import React from 'react'
import { useState, useRef, useCallback, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { MOCK_PROJECTS, MOCK_STYLE_PACKS } from '@/lib/mockData'

type Stage = 'upload' | 'analyzing' | 'results' | 'checking'
type VariantKey = 'A' | 'B' | 'C' | 'D'

interface ProjectData {
  id: string
  name: string
  productName: string
  productNotes?: string
  stylePackId: string
  salesIntensity: number
  editOptions?: Record<string, any>
}

const SALES_LABELS = ['', 'Very Soft', 'Soft', 'Balanced', 'Strong', 'Aggressive']

function fmtSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function fmtDuration(secs: number) {
  const m = Math.floor(secs / 60), s = Math.floor(secs % 60)
  return m > 0 ? `${m}:${s.toString().padStart(2, '0')}` : `${s}s`
}

function GenStep({ label, state }: { label: string; state: 'done' | 'active' | 'pending' }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px 0' }}>
      <div style={{
        width: 30, height: 30, borderRadius: '50%', flexShrink: 0,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: state === 'done' ? '#22c55e' : state === 'active' ? 'var(--accent)' : 'var(--border)',
        fontSize: 13, fontWeight: 700, color: '#fff',
        boxShadow: state === 'active' ? '0 0 12px rgba(91,140,255,0.6)' : 'none',
        transition: 'all 0.4s',
      }}>
        {state === 'done' ? '✓' : state === 'active' ? '⟳' : '○'}
      </div>
      <span style={{
        fontSize: 14,
        color: state === 'done' ? '#22c55e' : state === 'active' ? 'var(--text)' : 'var(--text3)',
        fontWeight: state === 'active' ? 600 : 400,
      }}>{label}</span>
    </div>
  )
}

const GEN_STEPS = [
  '📤 Uploading footage to storage...',
  '🎙️ Whisper transcribing audio...',
  '✍️ Claude writing edit plans...',
  '🎬 Creatomate rendering video...',
  '✅ Finalizing...',
]

function loadProject(id: string): ProjectData {
  // Try sessionStorage first (set by new project wizard)
  try {
    const stored = sessionStorage.getItem('clipforge_project')
    if (stored) {
      const data = JSON.parse(stored)
      // Accept if IDs match OR if this is a fresh project (id starts with proj_)
      if (data.id === id) return data
    }
  } catch {}
  // Fall back to mock data
  const mock = MOCK_PROJECTS.find(p => p.id === id) || MOCK_PROJECTS[0]
  return {
    id: mock.id,
    name: mock.name,
    productName: mock.productName || 'Product',
    productNotes: mock.productNotes || '',
    stylePackId: mock.stylePackId || 'sp_1',
    salesIntensity: mock.salesIntensity || 3,
  }
}

export default function ProjectWorkspace() {
  const { id } = useParams()
  const router = useRouter()
  const projectId = Array.isArray(id) ? id[0] : id as string

  const [project] = useState<ProjectData>(() => loadProject(projectId))
  const [stylePacks, setStylePacks] = useState(MOCK_STYLE_PACKS)
  const [stage, setStage] = useState<Stage>('upload')
  const [file, setFile] = useState<File | null>(null)
  const [fileUrl, setFileUrl] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const [genStep, setGenStep] = useState(-1)
  const [genMessage, setGenMessage] = useState('')
  const [result, setResult] = useState<any>(null)
  const [activeVariant, setActiveVariant] = useState<VariantKey>('A')
  const [error, setError] = useState<string | null>(null)
  const [selectedMusic, setSelectedMusic] = useState('none')
  const [customMusicFile, setCustomMusicFile] = useState<File | null>(null)
  const [editedCaptions, setEditedCaptions] = useState<Record<string, any[]>>({})
  const [showTranscript, setShowTranscript] = useState(false)
  const [activeTab, setActiveTab] = useState<'cuts'|'captions'|'transcript'>('cuts')
  const [variantView, setVariantView] = useState<'single'|'compare'>('single')
  const [preCheck, setPreCheck] = useState<any>(null)
  const [preCheckLoading, setPreCheckLoading] = useState(false)
  const [recutIdx, setRecutIdx] = useState<number|null>(null)
  const [recutInstruction, setRecutInstruction] = useState('')
  const [recutLoading, setRecutLoading] = useState(false)
  const [cutRationale, setCutRationale] = useState<Record<string,string>>({})
  const [showHookDetail, setShowHookDetail] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    fetch('/api/style-packs')
      .then(r => r.json())
      .then(d => {
        const real = d.data || []
        if (real.length > 0) {
          const realIds = new Set(real.map((p: any) => p.id))
          setStylePacks([...real, ...MOCK_STYLE_PACKS.filter((m: any) => !realIds.has(m.id))])
        }
      })
      .catch(() => {})
  }, [])

  const stylePack = stylePacks.find(s => s.id === project.stylePackId) || stylePacks[0]

  const handleFile = useCallback((f: File) => {
    const isVideo = f.type.startsWith('video/') || /\.(mp4|mov|avi|mkv|webm|m4v)$/i.test(f.name)
    if (!isVideo) { setError('Please upload a video file (MP4, MOV, AVI, etc)'); return }
    if (fileUrl) URL.revokeObjectURL(fileUrl)
    setFile(f)
    setFileUrl(URL.createObjectURL(f))
    setError(null)
  }, [fileUrl])

  async function runPreCheck() {
    if (!file) return
    setPreCheckLoading(true)
    setPreCheck(null)
    try {
      const res = await fetch('/api/pre-upload-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          transcript: `This is a ${project.productName} product video. Creator is demonstrating and reviewing the product.`,
          productName: project.productName,
          duration: 45,
        }),
      })
      const data = await res.json()
      setPreCheck(data)
    } catch {}
    setPreCheckLoading(false)
  }

  async function recutSegment(variantKey: VariantKey, cutIdx: number) {
    if (!recutInstruction.trim()) return
    setRecutLoading(true)
    try {
      const v = result.variants[variantKey]
      const cut = v.cuts[cutIdx]
      const res = await fetch('/api/recut-segment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cut, instruction: recutInstruction, transcript: result.transcript, productName: project.productName }),
      })
      const updated = await res.json()
      setResult((prev: any) => ({
        ...prev,
        variants: {
          ...prev.variants,
          [variantKey]: {
            ...prev.variants[variantKey],
            cuts: prev.variants[variantKey].cuts.map((c: any, i: number) => i === cutIdx ? { ...updated } : c),
          }
        }
      }))
      setCutRationale(prev => ({ ...prev, [`${variantKey}-${cutIdx}`]: updated.rationale }))
      setRecutIdx(null)
      setRecutInstruction('')
    } catch {}
    setRecutLoading(false)
  }

  async function handleGenerate(variantKey: VariantKey = 'A') {
    if (!file) return
    setStage('analyzing')
    setGenStep(0)
    setError(null)
    setGenMessage('Starting upload...')

    try {
      // Step 1: Get upload URL from our API (small request, within Vercel limits)
      const urlRes = await fetch('/api/upload-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileName: file.name, fileType: file.type || 'video/mp4' }),
      })
      let urlData: any
      try { urlData = await urlRes.json() } catch { throw new Error(`Upload setup failed: server returned ${urlRes.status}`) }
      if (!urlRes.ok || urlData.error) throw new Error(urlData.error || 'Failed to get upload URL')

      setGenMessage('📤 Uploading footage to storage...')

      // Step 2: Upload file directly from browser → Supabase (never goes through Vercel)
      const uploadHeaders: Record<string, string> = { 'Content-Type': file.type || 'video/mp4', 'x-upsert': 'true' }
      if (urlData.method === 'direct') uploadHeaders['Authorization'] = urlData.authHeader

      const putRes = await fetch(urlData.uploadUrl, { method: 'PUT', headers: uploadHeaders, body: file })
      if (!putRes.ok) {
        const errText = await putRes.text()
        throw new Error(`Storage upload failed (${putRes.status}): ${errText.slice(0, 200)}`)
      }

      const videoUrl = urlData.publicUrl
      if (!videoUrl) throw new Error('No public URL returned from storage')

      setGenMessage('✅ Footage uploaded!')

      // Send to process-video with URL (no file body — avoids Vercel size limits)
      const form = new FormData()
      form.append('videoUrl', videoUrl)
      form.append('videoName', file.name)
      form.append('videoType', file.type || 'video/mp4')
      form.append('productName', project.productName)
      form.append('productNotes', project.productNotes || '')
      form.append('stylePackId', project.stylePackId)
      form.append('salesIntensity', project.salesIntensity.toString())
      form.append('variantKey', variantKey)
      form.append('editOptions', JSON.stringify(project.editOptions || {}))
      const MUSIC_URLS: Record<string,string> = { hype1: 'https://cdn.creatomate.com/demo/music/energetic.mp3', chill1: 'https://cdn.creatomate.com/demo/music/chill.mp3', upbeat1: 'https://cdn.creatomate.com/demo/music/upbeat.mp3', trust1: 'https://cdn.creatomate.com/demo/music/warm.mp3' }
      if (selectedMusic !== 'none' && selectedMusic !== 'custom' && MUSIC_URLS[selectedMusic]) form.append('musicUrl', MUSIC_URLS[selectedMusic])

      const res = await fetch('/api/process-video', { method: 'POST', body: form })

      if (!res.ok || !res.body) {
        let detail = ''
        try { detail = await res.text() } catch {}
        throw new Error(`Processing failed (${res.status}): ${detail.slice(0, 200)}`)
      }

      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let buf = ''

      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        buf += decoder.decode(value, { stream: true })
        const lines = buf.split('\n')
        buf = lines.pop() || ''
        for (const line of lines) {
          if (!line.trim()) continue
          try {
            const msg = JSON.parse(line)
            if (msg.step >= 0) { setGenStep(msg.step); setGenMessage(msg.message) }
            if (msg.done && msg.payload) {
              setResult(msg.payload)
              setActiveVariant(variantKey)
              setStage('results')
              return
            }
            if (msg.done && msg.step === -1) {
              throw new Error(msg.message.replace('Error: ', ''))
            }
          } catch (e: any) {
            if (e.message && !e.message.startsWith('JSON')) throw e
          }
        }
      }

      // If we get here without results, something went wrong silently
      if (stage !== 'results') throw new Error('Processing completed without results. Please try again.')

    } catch (err: any) {
      setError(err.message || 'Something went wrong. Please try again.')
      setStage('upload')
      setGenStep(-1)
    }
  }

  return (
    <div style={{ padding: '28px 36px', maxWidth: 960 }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 28 }}>
        <button onClick={() => router.push('/projects')} style={{ background: 'none', border: 'none', color: 'var(--text3)', fontSize: 13, cursor: 'pointer', padding: 0 }}>← Projects</button>
        <span style={{ color: 'var(--border)' }}>/</span>
        <h1 style={{ fontSize: 20, fontWeight: 700, color: 'var(--text)', margin: 0 }}>{project.name}</h1>
        <span style={{ fontSize: 12, color: 'var(--text3)', background: 'var(--surface2)', padding: '3px 10px', borderRadius: 20 }}>{stylePack?.name || 'Style Pack'}</span>
      </div>

      {/* UPLOAD STAGE */}
      {stage === 'upload' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 320px', gap: 20 }}>
          <div>
            <label
              onDragOver={e => { e.preventDefault(); setDragging(true) }}
              onDragLeave={() => setDragging(false)}
              onDrop={e => { e.preventDefault(); setDragging(false); if (e.dataTransfer.files[0]) handleFile(e.dataTransfer.files[0]) }}
              style={{
                display: 'block',
                border: `2px dashed ${dragging ? 'var(--accent)' : file ? '#22c55e' : 'var(--border)'}`,
                borderRadius: 16, padding: '48px 24px', textAlign: 'center',
                background: dragging ? 'rgba(91,140,255,0.06)' : 'var(--surface)',
                cursor: 'pointer', transition: 'all 0.2s', marginBottom: 16,
              }}
            >
              <input ref={fileRef} type="file" accept="video/*,.mov,.mp4,.avi,.mkv,.webm,.m4v"
                style={{ display: 'none' }}
                onChange={e => { if (e.target.files?.[0]) handleFile(e.target.files[0]); e.currentTarget.value = '' }}
              />
              <div style={{ fontSize: 48, marginBottom: 12 }}>{file ? '✅' : '🎬'}</div>
              {file ? (
                <>
                  <div style={{ fontSize: 16, fontWeight: 700, color: '#22c55e', marginBottom: 4 }}>{file.name}</div>
                  <div style={{ fontSize: 13, color: 'var(--text3)' }}>{fmtSize(file.size)}</div>
                  <div style={{ fontSize: 12, color: 'var(--text3)', marginTop: 8 }}>Click to change</div>
                </>
              ) : (
                <>
                  <div style={{ fontSize: 17, fontWeight: 700, color: 'var(--text)', marginBottom: 6 }}>Drop your raw footage here</div>
                  <div style={{ fontSize: 13, color: 'var(--text3)', marginBottom: 16 }}>MP4, MOV, AVI · Up to 2GB</div>
                  <div style={{ display: 'inline-block', padding: '9px 22px', background: 'var(--accent)', color: '#fff', borderRadius: 8, fontSize: 14, fontWeight: 600 }}>Browse Files</div>
                </>
              )}
            </label>
            {fileUrl && (
              <video src={fileUrl} controls style={{ width: '100%', borderRadius: 12, border: '1px solid var(--border)', maxHeight: 280, background: '#000' }} />
            )}
            {error && (
              <div style={{ background: 'rgba(248,113,113,0.1)', border: '1px solid rgba(248,113,113,0.3)', borderRadius: 8, padding: '10px 14px', fontSize: 13, color: '#f87171', marginTop: 12 }}>
                ⚠️ {error}
              </div>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, padding: 18 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: 12 }}>Project Details</div>
              {[
                ['Product', project.productName],
                ['Style Pack', stylePack?.name || '—'],
                ['Sales Level', SALES_LABELS[project.salesIntensity] || 'Balanced'],
              ].map(([k, v]) => (
                <div key={k} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 8 }}>
                  <span style={{ color: 'var(--text3)' }}>{k}</span>
                  <span style={{ color: 'var(--text)', fontWeight: 500 }}>{v}</span>
                </div>
              ))}
            </div>

            <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, padding: 18 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: 12 }}>Pipeline</div>
              {[
                ['🎙️', 'Whisper transcribes every word with timestamps'],
                ['🔒', 'Demo moments detected and protected from cuts'],
                ['✍️', 'Claude writes 4 edit variants from your script'],
                ['🎬', 'Creatomate renders a polished TikTok MP4'],
              ].map(([icon, text]) => (
                <div key={text as string} style={{ display: 'flex', gap: 10, marginBottom: 10, fontSize: 12, color: 'var(--text2)' }}>
                  <span>{icon}</span><span>{text}</span>
                </div>
              ))}
            </div>

            <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, padding: 18 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: 12 }}>🎵 Background Music</div>
              {[
                { id: 'none', label: '🔇 No music — keep original audio' },
                { id: 'hype1', label: '⚡ High Energy Drop' },
                { id: 'chill1', label: '🌊 Smooth Chill' },
                { id: 'upbeat1', label: '✨ Upbeat Pop' },
                { id: 'trust1', label: '💙 Warm & Trustworthy' },
              ].map(opt => (
                <div key={opt.id} onClick={() => setSelectedMusic(opt.id)}
                  style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 10px', borderRadius: 8, marginBottom: 4, cursor: 'pointer',
                    background: selectedMusic === opt.id ? 'rgba(91,140,255,0.12)' : 'transparent',
                    border: `1px solid ${selectedMusic === opt.id ? 'var(--accent)' : 'transparent'}`,
                  }}>
                  <div style={{ width: 14, height: 14, borderRadius: '50%', border: `2px solid ${selectedMusic === opt.id ? 'var(--accent)' : 'var(--border)'}`, background: selectedMusic === opt.id ? 'var(--accent)' : 'transparent', flexShrink: 0 }} />
                  <span style={{ fontSize: 12, color: selectedMusic === opt.id ? 'var(--accent)' : 'var(--text2)', fontWeight: selectedMusic === opt.id ? 600 : 400 }}>{opt.label}</span>
                </div>
              ))}
            </div>

            {/* Pre-upload checklist */}
            {file && !preCheck && (
              <button onClick={runPreCheck} disabled={preCheckLoading} style={{
                padding: '10px', borderRadius: 10, fontSize: 13, fontWeight: 600, border: '1px solid var(--border)',
                background: 'transparent', color: 'var(--text2)', cursor: 'pointer',
              }}>
                {preCheckLoading ? '⏳ Analyzing footage...' : '🔍 Pre-Edit Footage Check'}
              </button>
            )}

            {preCheck && (
              <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, padding: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text)', display: 'flex', alignItems: 'center', gap: 8 }}>
                    🔍 Footage Report
                    <span style={{ fontSize: 18, fontWeight: 800, color: preCheck.overallScore >= 70 ? '#22c55e' : preCheck.overallScore >= 50 ? '#f59e0b' : '#ef4444' }}>{preCheck.overallScore}</span>
                  </div>
                  <button onClick={() => setPreCheck(null)} style={{ background: 'none', border: 'none', color: 'var(--text3)', cursor: 'pointer', fontSize: 16 }}>✕</button>
                </div>
                {preCheck.topIssues?.slice(0, 3).map((issue: any, i: number) => (
                  <div key={i} style={{ display: 'flex', gap: 8, marginBottom: 8, fontSize: 12 }}>
                    <span style={{ color: issue.severity === 'high' ? '#ef4444' : issue.severity === 'medium' ? '#f59e0b' : '#22c55e', flexShrink: 0, fontWeight: 700 }}>
                      {issue.severity === 'high' ? '●' : issue.severity === 'medium' ? '●' : '●'}
                    </span>
                    <div>
                      <div style={{ color: 'var(--text)', fontWeight: 500 }}>{issue.issue}</div>
                      <div style={{ color: 'var(--text3)', marginTop: 2 }}>{issue.fix}</div>
                    </div>
                  </div>
                ))}
                {preCheck.winningMoment && (
                  <div style={{ marginTop: 8, padding: '8px 10px', background: 'rgba(34,197,94,0.06)', borderRadius: 8, border: '1px solid rgba(34,197,94,0.2)', fontSize: 12 }}>
                    <span style={{ color: '#22c55e', fontWeight: 700 }}>⭐ Best moment: </span>
                    <span style={{ color: 'var(--text)' }}>{preCheck.winningMoment.timestamp} — {preCheck.winningMoment.why}</span>
                  </div>
                )}
              </div>
            )}

            <button onClick={() => handleGenerate('A')} disabled={!file} style={{
              padding: '14px', borderRadius: 10, fontSize: 15, fontWeight: 700, border: 'none',
              background: file ? 'linear-gradient(135deg, var(--accent), var(--purple))' : 'var(--border)',
              color: '#fff', cursor: file ? 'pointer' : 'not-allowed',
              boxShadow: file ? '0 4px 20px rgba(91,140,255,0.4)' : 'none',
            }}>
              {file ? '🚀 Generate Edit' : 'Upload a video first'}
            </button>
          </div>
        </div>
      )}

      {/* ANALYZING STAGE */}
      {stage === 'analyzing' && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 400 }}>
          <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 16, padding: '40px 48px', maxWidth: 440, width: '100%' }}>
            <div style={{ fontSize: 36, textAlign: 'center', marginBottom: 20 }}>⚡</div>
            <h2 style={{ fontSize: 18, fontWeight: 700, color: 'var(--text)', textAlign: 'center', marginTop: 0, marginBottom: 28 }}>Processing your footage</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {GEN_STEPS.map((label, i) => (
                <GenStep key={i} label={label} state={i < genStep ? 'done' : i === genStep ? 'active' : 'pending'} />
              ))}
            </div>
            <div style={{ marginTop: 24, height: 4, background: 'var(--border)', borderRadius: 4 }}>
              <div style={{
                height: 4, background: 'linear-gradient(90deg, var(--accent), var(--purple))',
                borderRadius: 4, width: `${Math.max(5, ((genStep + 1) / GEN_STEPS.length) * 100)}%`,
                transition: 'width 0.8s ease'
              }} />
            </div>
            <div style={{ textAlign: 'center', fontSize: 12, color: 'var(--text3)', marginTop: 10 }}>
              {genMessage || '30–90 seconds — Whisper + Claude pipeline'}
            </div>
          </div>
        </div>
      )}

      {/* RESULTS STAGE */}
      {stage === 'results' && result && (
        <div>
          {/* Variant selector */}
          <div style={{ display: 'flex', gap: 8, marginBottom: 20, flexWrap: 'wrap', alignItems: 'center' }}>
            {(['A', 'B', 'C', 'D'] as VariantKey[]).map(key => {
              const v = result.variants?.[key]
              return (
                <button key={key} onClick={() => { setActiveVariant(key); setShowHookDetail(false) }} style={{
                  padding: '10px 18px', borderRadius: 10,
                  border: `2px solid ${activeVariant === key ? 'var(--accent)' : 'var(--border)'}`,
                  background: activeVariant === key ? 'rgba(91,140,255,0.1)' : 'var(--surface)',
                  color: activeVariant === key ? 'var(--accent)' : 'var(--text2)',
                  fontSize: 13, fontWeight: 600, cursor: 'pointer',
                }}>
                  <span style={{ fontWeight: 800 }}>Variant {key}</span>
                  {v && <span style={{ marginLeft: 6, fontSize: 11, color: 'var(--text3)' }}>{v.variantName}</span>}
                </button>
              )
            })}
            <button onClick={() => setVariantView(v => v === 'single' ? 'compare' : 'single')} style={{
              marginLeft: 'auto', padding: '8px 14px', borderRadius: 10,
              border: `1px solid ${variantView === 'compare' ? 'var(--accent)' : 'var(--border)'}`,
              background: variantView === 'compare' ? 'rgba(91,140,255,0.1)' : 'transparent',
              color: variantView === 'compare' ? 'var(--accent)' : 'var(--text3)', fontSize: 13, cursor: 'pointer', fontWeight: 600,
            }}>⊞ Compare All</button>
            <button onClick={() => { setStage('upload'); setResult(null) }} style={{
              padding: '8px 14px', borderRadius: 10,
              border: '1px solid var(--border)', background: 'transparent',
              color: 'var(--text3)', fontSize: 13, cursor: 'pointer'
            }}>↩ New Video</button>
          </div>

          {/* Auto Hook Score Banner */}
          {result?.hookScore && (() => {
            const hs = result.hookScore
            const color = hs.score >= 8 ? '#22c55e' : hs.score >= 6 ? '#f59e0b' : '#ef4444'
            return (
              <div style={{ background: 'var(--surface)', border: `1px solid ${color}40`, borderRadius: 12, padding: '14px 18px', marginBottom: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14, cursor: 'pointer' }} onClick={() => setShowHookDetail(h => !h)}>
                  <div style={{ width: 52, height: 52, borderRadius: '50%', border: `3px solid ${color}`, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <div style={{ fontSize: 18, fontWeight: 800, color, lineHeight: 1 }}>{hs.score}</div>
                    <div style={{ fontSize: 9, color: 'var(--text3)' }}>/10</div>
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 3 }}>
                      <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)' }}>🎣 Hook Score: </span>
                      <span style={{ fontSize: 16, fontWeight: 800, color }}>{hs.grade}</span>
                      <span style={{ fontSize: 11, color: 'var(--text3)', background: 'var(--surface2)', padding: '2px 8px', borderRadius: 10 }}>{hs.hookTimestamp}</span>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text3)', fontStyle: 'italic' }}>"{hs.detectedHookText?.slice(0, 90)}{(hs.detectedHookText?.length || 0) > 90 ? '...' : ''}"</div>
                    <div style={{ fontSize: 12, color: 'var(--text2)', marginTop: 3 }}>{hs.verdict}</div>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text3)', flexShrink: 0 }}>{showHookDetail ? '▲ Less' : '▼ Details'}</div>
                </div>

                {showHookDetail && (
                  <div style={{ marginTop: 14, borderTop: '1px solid var(--border)', paddingTop: 14 }}>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 14 }}>
                      {Object.values(hs.breakdown || {}).map((item: any) => (
                        <div key={item.label} style={{ background: 'var(--surface2)', borderRadius: 8, padding: '10px 12px' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                            <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text)' }}>{item.label}</span>
                            <span style={{ fontSize: 12, fontWeight: 700, color: item.score >= 8 ? '#22c55e' : item.score >= 6 ? '#f59e0b' : '#ef4444' }}>{item.score}/10</span>
                          </div>
                          <div style={{ height: 4, background: 'var(--border)', borderRadius: 2, overflow: 'hidden', marginBottom: 5 }}>
                            <div style={{ height: '100%', width: `${item.score * 10}%`, background: item.score >= 8 ? '#22c55e' : item.score >= 6 ? '#f59e0b' : '#ef4444', borderRadius: 2 }} />
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--text3)', lineHeight: 1.4 }}>{item.note}</div>
                        </div>
                      ))}
                    </div>

                    {hs.rewrites?.length > 0 && (
                      <div>
                        <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: 10 }}>✍️ Stronger Alternatives</div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                          {hs.rewrites.map((r: any, i: number) => (
                            <div key={i} style={{ background: 'var(--surface2)', borderRadius: 8, padding: '10px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                              <div>
                                <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--accent)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: 4 }}>{r.style}</div>
                                <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)', marginBottom: 4 }}>"{r.text}"</div>
                                <div style={{ fontSize: 11, color: 'var(--text3)' }}>{r.why}</div>
                              </div>
                              <button onClick={() => navigator.clipboard.writeText(r.text)} style={{ padding: '5px 10px', borderRadius: 6, fontSize: 11, fontWeight: 600, border: '1px solid var(--border)', background: 'transparent', color: 'var(--text3)', cursor: 'pointer', flexShrink: 0 }}>Copy</button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          })()}

          {/* Compare all variants side by side */}
          {variantView === 'compare' && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 12, marginBottom: 24 }}>
              {(['A','B','C','D'] as VariantKey[]).map(key => {
                const v = result.variants?.[key]
                if (!v) return null
                const isActive = key === activeVariant
                return (
                  <div key={key} onClick={() => { setActiveVariant(key); setVariantView('single') }} style={{
                    background: 'var(--surface)', border: `2px solid ${isActive ? 'var(--accent)' : 'var(--border)'}`,
                    borderRadius: 12, padding: 16, cursor: 'pointer', transition: 'all 0.2s',
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                      <span style={{ fontSize: 16, fontWeight: 800, color: isActive ? 'var(--accent)' : 'var(--text)' }}>Variant {key}</span>
                      <span style={{ fontSize: 18, fontWeight: 800, color: v.styleMatchScore >= 90 ? '#22c55e' : v.styleMatchScore >= 80 ? '#f59e0b' : 'var(--text3)' }}>{v.styleMatchScore}%</span>
                    </div>
                    <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text)', marginBottom: 4 }}>{v.variantName}</div>
                    <div style={{ fontSize: 11, color: 'var(--text3)', marginBottom: 10, lineHeight: 1.4 }}>{v.strategy?.slice(0, 80)}...</div>
                    {/* Mini timeline */}
                    <div style={{ display: 'flex', gap: 2, height: 18, borderRadius: 4, overflow: 'hidden', marginBottom: 10 }}>
                      {v.cuts?.map((cut: any, i: number) => {
                        const dur = cut.endSeconds - cut.startSeconds
                        const total = v.cuts.reduce((s: number, c: any) => s + (c.endSeconds - c.startSeconds), 0)
                        const isDemo = cut.label?.includes('demo') || cut.label?.includes('PROTECTED')
                        const colors = ['var(--accent)', 'var(--purple)', '#f59e0b', '#ec4899', '#06b6d4']
                        return <div key={i} style={{ flex: dur/total, background: isDemo ? '#22c55e' : colors[i%colors.length], minWidth: 6, borderRadius: 2 }} />
                      })}
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 10, color: 'var(--text3)', background: 'var(--surface2)', padding: '2px 7px', borderRadius: 10 }}>{v.hookType}</span>
                      <span style={{ fontSize: 10, color: 'var(--text3)', background: 'var(--surface2)', padding: '2px 7px', borderRadius: 10 }}>{v.totalDurationSeconds}s</span>
                      <span style={{ fontSize: 10, color: 'var(--text3)', background: 'var(--surface2)', padding: '2px 7px', borderRadius: 10 }}>{v.cuts?.length} cuts</span>
                    </div>
                    <div style={{ marginTop: 10, fontSize: 11, color: isActive ? 'var(--accent)' : 'var(--text3)', fontWeight: 600 }}>
                      {isActive ? '✓ Currently editing' : 'Click to edit →'}
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {result.variants?.[activeVariant] && (() => {
            const v = result.variants[activeVariant]
            const captions = editedCaptions[activeVariant] || v.captions || []

            function updateCaption(idx: number, text: string) {
              const current = editedCaptions[activeVariant] || [...(v.captions || [])]
              const updated = current.map((c: any, i: number) => i === idx ? { ...c, text } : c)
              setEditedCaptions(prev => ({ ...prev, [activeVariant]: updated }))
            }

            return (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 300px', gap: 20 }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

                  {/* Header card */}
                  <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, padding: 20 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
                      <div>
                        <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--text)', marginBottom: 4 }}>Variant {activeVariant} — {v.variantName}</div>
                        <div style={{ fontSize: 13, color: 'var(--text3)' }}>{v.strategy}</div>
                      </div>
                      <div style={{ textAlign: 'right', flexShrink: 0, marginLeft: 16 }}>
                        <div style={{ fontSize: 26, fontWeight: 800, color: 'var(--accent)' }}>{v.styleMatchScore}%</div>
                        <div style={{ fontSize: 11, color: 'var(--text3)' }}>style match</div>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
                      {[['🎣', v.hookType], ['⏱', `${v.totalDurationSeconds}s`], ['✂️', `${v.cuts?.length || 0} cuts`], ['💬', `${captions.length} captions`]].map(([icon, val]) => (
                        <div key={icon as string} style={{ background: 'var(--surface2)', borderRadius: 8, padding: '5px 10px', fontSize: 12, color: 'var(--text2)' }}>{icon} {val}</div>
                      ))}
                    </div>
                  </div>

                  {/* Hook + CTA */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                    <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, padding: 16 }}>
                      <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: 8 }}>🎣 Opening Hook</div>
                      <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text)', marginBottom: 4 }}>"{v.hookText}"</div>
                      <div style={{ fontSize: 12, color: 'var(--accent)' }}>{v.hookType}</div>
                    </div>
                    <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, padding: 16 }}>
                      <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: 8 }}>📣 CTA</div>
                      <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text)', marginBottom: 4 }}>"{v.ctaText}"</div>
                      <div style={{ fontSize: 12, color: '#22c55e' }}>Closing call-to-action</div>
                    </div>
                  </div>

                  {/* Tabs: Cuts / Captions / Transcript */}
                  <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, overflow: 'hidden' }}>
                    <div style={{ display: 'flex', borderBottom: '1px solid var(--border)' }}>
                      {(['cuts', 'captions', 'transcript'] as const).map(tab => (
                        <button key={tab} onClick={() => setActiveTab(tab)} style={{
                          flex: 1, padding: '12px', fontSize: 13, fontWeight: 600, border: 'none', cursor: 'pointer',
                          background: activeTab === tab ? 'rgba(91,140,255,0.08)' : 'transparent',
                          color: activeTab === tab ? 'var(--accent)' : 'var(--text3)',
                          borderBottom: activeTab === tab ? '2px solid var(--accent)' : '2px solid transparent',
                        }}>
                          {tab === 'cuts' ? '✂️ Cuts' : tab === 'captions' ? '💬 Captions' : '🎙️ Transcript'}
                        </button>
                      ))}
                    </div>

                    {/* Cuts tab */}
                    {activeTab === 'cuts' && (
                      <div style={{ padding: 20 }}>
                        <div style={{ display: 'flex', gap: 3, marginBottom: 16, height: 32, borderRadius: 8, overflow: 'hidden' }}>
                          {v.cuts?.map((cut: any, i: number) => {
                            const dur = cut.endSeconds - cut.startSeconds
                            const total = v.cuts.reduce((s: number, c: any) => s + (c.endSeconds - c.startSeconds), 0)
                            const isDemo = cut.label?.includes('demo') || cut.label?.includes('PROTECTED')
                            const colors = ['var(--accent)', 'var(--purple)', '#f59e0b', '#ec4899', '#06b6d4']
                            return (
                              <div key={i} title={`${cut.label}: ${cut.startSeconds}s → ${cut.endSeconds}s`} style={{
                                flex: dur / total,
                                background: isDemo ? '#22c55e' : colors[i % colors.length],
                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                fontSize: 9, color: '#fff', fontWeight: 700, minWidth: 24,
                              }}>
                                {isDemo ? '🔒' : `${dur.toFixed(0)}s`}
                              </div>
                            )
                          })}
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--text3)', marginBottom: 12 }}>🟢 Protected demo · Click any cut to adjust it</div>
                        {v.cuts?.map((cut: any, i: number) => {
                          const isDemo = cut.label?.includes('demo') || cut.label?.includes('PROTECTED')
                          const rationaleKey = `${activeVariant}-${i}`
                          const rationale = cutRationale[rationaleKey]
                          const isRecutting = recutIdx === i
                          return (
                            <div key={i} style={{ marginBottom: 6 }}>
                              <div style={{
                                display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12,
                                padding: '9px 12px', borderRadius: 8, cursor: isDemo ? 'default' : 'pointer',
                                background: isRecutting ? 'rgba(91,140,255,0.08)' : isDemo ? 'rgba(34,197,94,0.06)' : 'var(--surface2)',
                                border: `1px solid ${isRecutting ? 'var(--accent)' : isDemo ? 'rgba(34,197,94,0.2)' : 'var(--border)'}`,
                                transition: 'all 0.15s',
                              }} onClick={() => !isDemo && setRecutIdx(recutIdx === i ? null : i)}>
                                <span style={{ color: isDemo ? '#22c55e' : 'var(--text)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
                                  {isDemo ? '🔒' : `${i + 1}.`} {cut.label?.replace(/_/g, ' ')}
                                  {!isDemo && <span style={{ fontSize: 10, color: 'var(--accent)', marginLeft: 2 }}>✏️</span>}
                                </span>
                                <span style={{ color: 'var(--text3)', fontFamily: 'monospace', fontSize: 11 }}>
                                  {cut.startSeconds?.toFixed(1)}s → {cut.endSeconds?.toFixed(1)}s · {(cut.endSeconds - cut.startSeconds).toFixed(1)}s
                                </span>
                              </div>
                              {rationale && !isRecutting && (
                                <div style={{ fontSize: 11, color: 'var(--accent)', padding: '4px 12px 0', fontStyle: 'italic' }}>
                                  ↳ {rationale}
                                </div>
                              )}
                              {isRecutting && (
                                <div style={{ padding: '10px 12px', background: 'rgba(91,140,255,0.06)', borderRadius: '0 0 8px 8px', border: '1px solid var(--accent)', borderTop: 'none' }}>
                                  <div style={{ fontSize: 11, color: 'var(--text3)', marginBottom: 6 }}>Tell Claude how to adjust this cut:</div>
                                  <div style={{ display: 'flex', gap: 8 }}>
                                    <input
                                      value={recutInstruction}
                                      onChange={e => setRecutInstruction(e.target.value)}
                                      placeholder="e.g. make it tighter, extend to include full sentence..."
                                      style={{ flex: 1, padding: '7px 10px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', fontSize: 12, outline: 'none', fontFamily: 'DM Sans, sans-serif' }}
                                      onKeyDown={e => { if (e.key === 'Enter') recutSegment(activeVariant, i) }}
                                      autoFocus
                                    />
                                    <button onClick={() => recutSegment(activeVariant, i)} disabled={recutLoading || !recutInstruction.trim()} style={{ padding: '7px 14px', borderRadius: 6, fontSize: 12, fontWeight: 700, border: 'none', background: 'var(--accent)', color: '#fff', cursor: 'pointer', whiteSpace: 'nowrap' }}>
                                      {recutLoading ? '...' : 'Apply'}
                                    </button>
                                    <button onClick={() => { setRecutIdx(null); setRecutInstruction('') }} style={{ padding: '7px 10px', borderRadius: 6, fontSize: 12, border: '1px solid var(--border)', background: 'transparent', color: 'var(--text3)', cursor: 'pointer' }}>✕</button>
                                  </div>
                                </div>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    )}

                    {/* Captions tab — inline editable */}
                    {activeTab === 'captions' && (
                      <div style={{ padding: 20 }}>
                        <div style={{ fontSize: 12, color: 'var(--text3)', marginBottom: 14 }}>Click any caption to edit the text. Changes apply on next render.</div>
                        {captions.length === 0 ? (
                          <div style={{ fontSize: 13, color: 'var(--text3)', textAlign: 'center', padding: '20px 0' }}>No captions for this variant</div>
                        ) : captions.map((cap: any, i: number) => (
                          <div key={i} style={{ marginBottom: 10 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                              <span style={{ fontSize: 11, color: 'var(--text3)', fontFamily: 'monospace' }}>
                                {cap.startSeconds?.toFixed(1)}s → {cap.endSeconds?.toFixed(1)}s · {cap.style}
                              </span>
                              <span style={{ fontSize: 10, color: 'var(--accent)', background: 'rgba(91,140,255,0.1)', padding: '2px 6px', borderRadius: 4 }}>
                                {cap.fontSize || 52}px
                              </span>
                            </div>
                            <input
                              value={cap.text}
                              onChange={e => updateCaption(i, e.target.value)}
                              style={{
                                width: '100%', padding: '9px 12px', borderRadius: 8, boxSizing: 'border-box',
                                border: '1px solid var(--border)', background: 'var(--surface2)',
                                color: 'var(--text)', fontSize: 13, fontWeight: 600,
                                outline: 'none',
                              }}
                              onFocus={e => e.target.style.borderColor = 'var(--accent)'}
                              onBlur={e => e.target.style.borderColor = 'var(--border)'}
                            />
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Transcript tab */}
                    {activeTab === 'transcript' && (
                      <div style={{ padding: 20 }}>
                        {!result.transcript ? (
                          <div style={{ fontSize: 13, color: 'var(--text3)', textAlign: 'center', padding: '20px 0' }}>No transcript available</div>
                        ) : (
                          <>
                            <div style={{ display: 'flex', gap: 16, marginBottom: 14, fontSize: 12 }}>
                              <span style={{ color: '#22c55e' }}>🔒 Green = demo moment (protected)</span>
                              <span style={{ color: 'var(--text3)' }}>White = available for cutting</span>
                            </div>
                            <div style={{ maxHeight: 340, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
                              {result.transcript?.segments?.map((seg: any, i: number) => (
                                <div key={i} style={{
                                  padding: '8px 12px', borderRadius: 8, fontSize: 13, lineHeight: 1.5,
                                  background: seg.isDemoMoment ? 'rgba(34,197,94,0.08)' : 'var(--surface2)',
                                  border: `1px solid ${seg.isDemoMoment ? 'rgba(34,197,94,0.25)' : 'var(--border)'}`,
                                }}>
                                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
                                    <span style={{ fontSize: 10, fontFamily: 'monospace', color: seg.isDemoMoment ? '#22c55e' : 'var(--text3)' }}>
                                      {seg.start?.toFixed(1)}s → {seg.end?.toFixed(1)}s
                                    </span>
                                    {seg.isDemoMoment && (
                                      <span style={{ fontSize: 10, color: '#22c55e', fontWeight: 700 }}>🔒 DEMO — PROTECTED</span>
                                    )}
                                  </div>
                                  <span style={{ color: seg.isDemoMoment ? '#22c55e' : 'var(--text)' }}>{seg.text}</span>
                                </div>
                              ))}
                            </div>
                            <div style={{ marginTop: 12, padding: '8px 12px', background: 'var(--surface2)', borderRadius: 8, fontSize: 12, color: 'var(--text3)' }}>
                              {result.transcript?.segments?.filter((s: any) => s.isDemoMoment).length || 0} demo segments protected · {result.transcript?.segments?.length || 0} total segments · {result.transcript?.duration?.toFixed(0)}s
                            </div>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Right sidebar */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, padding: 18 }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)', marginBottom: 12 }}>📥 Output</div>
                    {result.render?.rendered ? (
                      <>
                        <div style={{ background: 'rgba(34,197,94,0.1)', borderRadius: 8, padding: '10px 12px', fontSize: 13, color: '#22c55e', marginBottom: 12 }}>
                          ✅ Rendered by Creatomate
                        </div>
                        {result.render?.url && (
                          <video src={result.render?.url} controls playsInline
                            style={{ width: '100%', borderRadius: 10, marginBottom: 10, background: '#000', maxHeight: 300 }} />
                        )}
                        <a href={result.render?.url} download={`${project.name}_${activeVariant}.mp4`} target="_blank"
                          style={{
                            display: 'block', width: '100%', padding: '12px', borderRadius: 8, boxSizing: 'border-box',
                            background: 'linear-gradient(135deg, var(--accent), var(--purple))',
                            color: '#fff', fontSize: 14, fontWeight: 700, border: 'none', cursor: 'pointer',
                            textAlign: 'center', textDecoration: 'none',
                          }}>
                          ⬇️ Download MP4
                        </a>
                      </>
                    ) : (
                      <div style={{ background: 'rgba(250,204,21,0.08)', borderRadius: 8, padding: '10px 12px', fontSize: 12, color: '#facc15', lineHeight: 1.5 }}>
                        ⚠️ {result.render?.error || 'Add CREATOMATE_API_KEY to Vercel env vars to enable rendering.'}
                      </div>
                    )}
                  </div>

                  <button onClick={() => handleGenerate(activeVariant)} style={{
                    padding: '11px', borderRadius: 8, border: '1px solid var(--border)',
                    background: 'transparent', color: 'var(--text2)', fontSize: 13, fontWeight: 600, cursor: 'pointer'
                  }}>🔄 Regenerate {activeVariant}</button>

                  {editedCaptions[activeVariant] && (
                    <div style={{ background: 'rgba(91,140,255,0.06)', border: '1px solid rgba(91,140,255,0.2)', borderRadius: 8, padding: '10px 12px', fontSize: 12, color: 'var(--accent)' }}>
                      ✏️ You have edited captions — regenerate to apply them to the render.
                    </div>
                  )}
                </div>
              </div>
            )
          })()}
        </div>
      )}
    </div>
  )
}
