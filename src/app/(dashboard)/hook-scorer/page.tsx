'use client'
import { useState } from 'react'

interface HookScore {
  score: number
  grade: string
  verdict: string
  breakdown: Record<string, { score: number; label: string; note: string }>
  weaknesses: string[]
  strengths: string[]
  rewrites: Array<{ style: string; text: string; why: string }>
}

function ScoreRing({ score }: { score: number }) {
  const color = score >= 8 ? '#22c55e' : score >= 6 ? '#f59e0b' : '#ef4444'
  const r = 36, circ = 2 * Math.PI * r
  const fill = (score / 10) * circ
  return (
    <div style={{ position: 'relative', width: 96, height: 96, flexShrink: 0 }}>
      <svg width="96" height="96" style={{ transform: 'rotate(-90deg)' }}>
        <circle cx="48" cy="48" r={r} fill="none" stroke="var(--border)" strokeWidth="7" />
        <circle cx="48" cy="48" r={r} fill="none" stroke={color} strokeWidth="7"
          strokeDasharray={`${fill} ${circ}`} strokeLinecap="round"
          style={{ transition: 'stroke-dasharray 0.8s cubic-bezier(0.4,0,0.2,1)' }} />
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ fontSize: 26, fontWeight: 800, color, lineHeight: 1 }}>{score}</div>
        <div style={{ fontSize: 11, color: 'var(--text3)', fontWeight: 600 }}>/10</div>
      </div>
    </div>
  )
}

function MiniBar({ score, label, note }: { score: number; label: string; note: string }) {
  const color = score >= 8 ? '#22c55e' : score >= 6 ? '#f59e0b' : '#ef4444'
  return (
    <div style={{ marginBottom: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 5 }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)' }}>{label}</span>
        <span style={{ fontSize: 13, fontWeight: 700, color }}>{score}/10</span>
      </div>
      <div style={{ height: 6, background: 'var(--border)', borderRadius: 3, overflow: 'hidden', marginBottom: 5 }}>
        <div style={{ height: '100%', width: `${score * 10}%`, background: color, borderRadius: 3, transition: 'width 0.8s cubic-bezier(0.4,0,0.2,1)' }} />
      </div>
      <div style={{ fontSize: 12, color: 'var(--text3)', lineHeight: 1.4 }}>{note}</div>
    </div>
  )
}

export default function HookScorerPage() {
  const [hookText, setHookText] = useState('')
  const [productName, setProductName] = useState('')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<HookScore | null>(null)
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null)

  async function scoreHook() {
    if (!hookText.trim()) return
    setLoading(true)
    setResult(null)
    try {
      const res = await fetch('/api/hook-score', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hookText, productName }),
      })
      setResult(await res.json())
    } catch {}
    setLoading(false)
  }

  function copyText(text: string, idx: number) {
    navigator.clipboard.writeText(text)
    setCopiedIdx(idx)
    setTimeout(() => setCopiedIdx(null), 1500)
  }

  const gradeColor = result
    ? result.score >= 8 ? '#22c55e' : result.score >= 6 ? '#f59e0b' : '#ef4444'
    : 'var(--accent)'

  return (
    <div style={{ padding: '32px 40px', maxWidth: 860, margin: '0 auto' }}>
      {/* Header */}
      <div style={{ marginBottom: 32 }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--accent)', textTransform: 'uppercase', letterSpacing: '2px', marginBottom: 8 }}>AI Tool</div>
        <h1 style={{ fontSize: 28, fontWeight: 800, color: 'var(--text)', margin: 0, marginBottom: 8 }}>🎣 Hook Scorer</h1>
        <p style={{ fontSize: 14, color: 'var(--text3)', margin: 0 }}>Paste your opening line. Claude scores it, tears it apart, and rewrites it 3 ways.</p>
      </div>

      {/* Input */}
      <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 14, padding: 24, marginBottom: 24 }}>
        <div style={{ marginBottom: 16 }}>
          <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '1px', display: 'block', marginBottom: 8 }}>Your Opening Hook</label>
          <textarea
            value={hookText}
            onChange={e => setHookText(e.target.value)}
            placeholder="e.g. &quot;Okay so I've been using this for 3 weeks and I literally can't believe the results...&quot;"
            rows={3}
            style={{
              width: '100%', padding: '12px 14px', borderRadius: 10, boxSizing: 'border-box',
              border: '1px solid var(--border)', background: 'var(--surface2)',
              color: 'var(--text)', fontSize: 14, lineHeight: 1.5, resize: 'vertical', outline: 'none',
              fontFamily: 'DM Sans, sans-serif',
            }}
            onFocus={e => e.target.style.borderColor = 'var(--accent)'}
            onBlur={e => e.target.style.borderColor = 'var(--border)'}
            onKeyDown={e => { if (e.key === 'Enter' && e.metaKey) scoreHook() }}
          />
        </div>
        <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end' }}>
          <div style={{ flex: 1 }}>
            <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '1px', display: 'block', marginBottom: 8 }}>Product Name (optional)</label>
            <input
              value={productName}
              onChange={e => setProductName(e.target.value)}
              placeholder="e.g. GlowSerum Pro"
              style={{
                width: '100%', padding: '10px 14px', borderRadius: 10, boxSizing: 'border-box',
                border: '1px solid var(--border)', background: 'var(--surface2)',
                color: 'var(--text)', fontSize: 14, outline: 'none', fontFamily: 'DM Sans, sans-serif',
              }}
              onFocus={e => e.target.style.borderColor = 'var(--accent)'}
              onBlur={e => e.target.style.borderColor = 'var(--border)'}
            />
          </div>
          <button
            onClick={scoreHook}
            disabled={!hookText.trim() || loading}
            style={{
              padding: '10px 28px', borderRadius: 10, fontSize: 14, fontWeight: 700, border: 'none',
              background: hookText.trim() && !loading ? 'linear-gradient(135deg, var(--accent), var(--purple))' : 'var(--border)',
              color: '#fff', cursor: hookText.trim() && !loading ? 'pointer' : 'not-allowed',
              boxShadow: hookText.trim() && !loading ? '0 4px 16px rgba(91,140,255,0.35)' : 'none',
              whiteSpace: 'nowrap', height: 42,
            }}>
            {loading ? '⏳ Scoring...' : '⚡ Score Hook'}
          </button>
        </div>
        <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 10 }}>Tip: ⌘ + Enter to score</div>
      </div>

      {/* Loading */}
      {loading && (
        <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 14, padding: 32, textAlign: 'center' }}>
          <div style={{ fontSize: 32, marginBottom: 12 }}>🧠</div>
          <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--text)', marginBottom: 6 }}>Claude is reading your hook...</div>
          <div style={{ fontSize: 13, color: 'var(--text3)' }}>Analyzing scroll-stop power, curiosity gap, retention risk</div>
        </div>
      )}

      {/* Results */}
      {result && !loading && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

          {/* Score header */}
          <div style={{ background: 'var(--surface)', border: `1px solid ${gradeColor}40`, borderRadius: 14, padding: 24, display: 'flex', gap: 24, alignItems: 'center' }}>
            <ScoreRing score={result.score} />
            <div style={{ flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
                <div style={{ fontSize: 28, fontWeight: 800, color: gradeColor }}>{result.grade}</div>
                <div style={{ fontSize: 13, color: 'var(--text3)', fontWeight: 500 }}>
                  {result.score >= 8 ? '🔥 Strong hook' : result.score >= 6 ? '⚠️ Needs work' : '❌ Will get scrolled'}
                </div>
              </div>
              <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--text)', fontStyle: 'italic' }}>"{result.verdict}"</div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            {/* Breakdown */}
            <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 14, padding: 20 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: 16 }}>Score Breakdown</div>
              {Object.values(result.breakdown).map((item: any) => (
                <MiniBar key={item.label} score={item.score} label={item.label} note={item.note} />
              ))}
            </div>

            {/* Strengths + Weaknesses */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {result.strengths?.length > 0 && (
                <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 14, padding: 20 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: '#22c55e', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: 12 }}>✅ What's Working</div>
                  {result.strengths.map((s, i) => (
                    <div key={i} style={{ fontSize: 13, color: 'var(--text)', lineHeight: 1.5, marginBottom: 6, display: 'flex', gap: 8 }}>
                      <span style={{ color: '#22c55e', flexShrink: 0 }}>→</span>{s}
                    </div>
                  ))}
                </div>
              )}
              {result.weaknesses?.length > 0 && (
                <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 14, padding: 20 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: '#ef4444', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: 12 }}>⚠️ What's Killing It</div>
                  {result.weaknesses.map((w, i) => (
                    <div key={i} style={{ fontSize: 13, color: 'var(--text)', lineHeight: 1.5, marginBottom: 6, display: 'flex', gap: 8 }}>
                      <span style={{ color: '#ef4444', flexShrink: 0 }}>→</span>{w}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Rewrites */}
          <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 14, padding: 24 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: 16 }}>✍️ 3 Rewrites from Claude</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {result.rewrites?.map((r, i) => (
                <div key={i} style={{ background: 'var(--surface2)', borderRadius: 10, padding: 16, border: '1px solid var(--border)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--accent)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: 8 }}>{r.style}</div>
                      <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text)', marginBottom: 8, lineHeight: 1.4 }}>"{r.text}"</div>
                      <div style={{ fontSize: 12, color: 'var(--text3)', lineHeight: 1.4 }}>{r.why}</div>
                    </div>
                    <button
                      onClick={() => copyText(r.text, i)}
                      style={{
                        padding: '7px 14px', borderRadius: 8, fontSize: 12, fontWeight: 600, border: '1px solid var(--border)',
                        background: copiedIdx === i ? 'rgba(34,197,94,0.1)' : 'transparent',
                        color: copiedIdx === i ? '#22c55e' : 'var(--text3)', cursor: 'pointer', whiteSpace: 'nowrap', flexShrink: 0,
                      }}>
                      {copiedIdx === i ? '✓ Copied' : 'Copy'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Try again */}
          <button onClick={() => setResult(null)} style={{
            padding: '10px', borderRadius: 8, border: '1px solid var(--border)',
            background: 'transparent', color: 'var(--text3)', fontSize: 13, cursor: 'pointer'
          }}>← Score another hook</button>
        </div>
      )}
    </div>
  )
}
