'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { STYLE_PACKS } from '@/lib/stylePacks'

function Toggle({ on, onClick, label, sub }: { on: boolean; onClick: () => void; label: string; sub?: string }) {
  return (
    <div onClick={onClick} style={{
      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      padding: '13px 16px', borderRadius: 10, cursor: 'pointer',
      border: `2px solid ${on ? 'var(--accent)' : 'var(--border)'}`,
      background: on ? 'rgba(91,140,255,0.06)' : 'var(--surface2)',
      transition: 'all 0.15s', marginBottom: 10,
    }}>
      <div>
        <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text)' }}>{label}</div>
        {sub && <div style={{ fontSize: 12, color: 'var(--text3)', marginTop: 2 }}>{sub}</div>}
      </div>
      <div style={{
        width: 40, height: 22, borderRadius: 11,
        background: on ? 'var(--accent)' : 'var(--border)',
        position: 'relative', flexShrink: 0, transition: 'background 0.2s',
      }}>
        <div style={{
          position: 'absolute', top: 3, left: on ? 21 : 3,
          width: 16, height: 16, borderRadius: '50%', background: '#fff',
          transition: 'left 0.2s', boxShadow: '0 1px 3px rgba(0,0,0,0.3)',
        }} />
      </div>
    </div>
  )
}

export default function NewProjectPage() {
  const router = useRouter()
  const [step, setStep] = useState(1)
  const [form, setForm] = useState({
    name: '', productName: '', productNotes: '', stylePackId: '', salesIntensity: 3,
  })
  const [loading, setLoading] = useState(false)
  const salesLabels = ['', 'Very Soft', 'Soft', 'Balanced', 'Strong', 'Aggressive']

  function update(field: string, value: any) { setForm(f => ({ ...f, [field]: value })) }

  async function handleCreate() {
    setLoading(true)
    const projectData = {
      id: `proj_${Date.now()}`,
      name: form.name,
      productName: form.productName,
      productNotes: form.productNotes,
      stylePackId: form.stylePackId || STYLE_PACKS[0].id,
      salesIntensity: form.salesIntensity,
    }
    try { sessionStorage.setItem('clipforge_project', JSON.stringify(projectData)) } catch {}
    router.push(`/projects/${projectData.id}`)
  }

  const selectedPack = STYLE_PACKS.find(s => s.id === form.stylePackId)

  return (
    <div style={{ padding: '32px 40px', maxWidth: 620 }}>
      <button onClick={() => step > 1 ? setStep(s => s - 1) : router.back()}
        style={{ background: 'none', border: 'none', color: 'var(--text3)', fontSize: 13, cursor: 'pointer', padding: 0, marginBottom: 12 }}>← Back</button>
      <h1 style={{ fontSize: 24, fontWeight: 700, color: 'var(--text)', margin: '0 0 4px' }}>New Project</h1>
      <p style={{ fontSize: 14, color: 'var(--text3)', marginBottom: 24 }}>Generate TikTok Shop video edits for your product</p>

      <div style={{ display: 'flex', gap: 6, marginBottom: 28 }}>
        {[1,2,3].map(s => (
          <div key={s} style={{ height: 4, flex: 1, borderRadius: 4, background: s <= step ? 'var(--accent)' : 'var(--border)', transition: 'background 0.3s' }} />
        ))}
      </div>

      <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 14, padding: 28 }}>

        {/* STEP 1 — Product Info */}
        {step === 1 && (
          <div>
            <h2 style={{ fontSize: 16, fontWeight: 700, color: 'var(--text)', marginTop: 0, marginBottom: 20 }}>📦 Product Info</h2>
            {[['Project Name', 'name', 'e.g. Summer Skincare Launch'], ['Product Name', 'productName', 'e.g. Glow Serum Pro']].map(([label, field, ph]) => (
              <div key={field}>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--text2)', marginBottom: 6 }}>{label}</label>
                <input value={(form as any)[field]} onChange={e => update(field, e.target.value)} placeholder={ph}
                  style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--surface2)', color: 'var(--text)', fontSize: 14, marginBottom: 14, outline: 'none', boxSizing: 'border-box' }} />
              </div>
            ))}
            <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--text2)', marginBottom: 6 }}>
              Key Benefits <span style={{ fontWeight: 400, color: 'var(--text3)' }}>(bullet points work great)</span>
            </label>
            <textarea value={form.productNotes} onChange={e => update('productNotes', e.target.value)}
              placeholder={'• Clinically tested\n• Results in 7 days\n• Under $30\n• Cruelty free'} rows={4}
              style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--surface2)', color: 'var(--text)', fontSize: 14, resize: 'vertical', outline: 'none', boxSizing: 'border-box', fontFamily: 'inherit' }} />
            <button onClick={() => setStep(2)} disabled={!form.name || !form.productName}
              style={{ marginTop: 20, width: '100%', padding: '12px', borderRadius: 8, background: form.name && form.productName ? 'var(--accent)' : 'var(--border)', color: '#fff', fontSize: 14, fontWeight: 600, border: 'none', cursor: form.name && form.productName ? 'pointer' : 'not-allowed' }}>
              Continue →
            </button>
          </div>
        )}

        {/* STEP 2 — Style Pack */}
        {step === 2 && (
          <div>
            <h2 style={{ fontSize: 16, fontWeight: 700, color: 'var(--text)', marginTop: 0, marginBottom: 6 }}>🎨 Edit Style</h2>
            <p style={{ fontSize: 13, color: 'var(--text3)', marginBottom: 18 }}>Controls pacing, cuts, captions, and music</p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 20 }}>
              {STYLE_PACKS.map(pack => (
                <div key={pack.id} onClick={() => update('stylePackId', pack.id)} style={{
                  padding: '16px', borderRadius: 10, cursor: 'pointer',
                  border: `2px solid ${form.stylePackId === pack.id ? 'var(--accent)' : 'var(--border)'}`,
                  background: form.stylePackId === pack.id ? 'rgba(91,140,255,0.08)' : 'var(--surface2)',
                  transition: 'all 0.15s',
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
                    <span style={{ fontSize: 20 }}>{pack.emoji}</span>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text)' }}>{pack.name}</div>
                      <div style={{ fontSize: 11, color: 'var(--text3)' }}>{pack.paceLabel} · {pack.targetDuration}s target</div>
                    </div>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text3)', marginBottom: 8, marginLeft: 30 }}>{pack.description}</div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginLeft: 30 }}>
                    {pack.tags.map(tag => (
                      <span key={tag} style={{ fontSize: 11, padding: '2px 8px', borderRadius: 20, background: 'rgba(91,140,255,0.12)', color: 'var(--accent)' }}>{tag}</span>
                    ))}
                    {pack.removeFiller && (
                      <span style={{ fontSize: 11, padding: '2px 8px', borderRadius: 20, background: 'rgba(34,197,94,0.12)', color: '#22c55e' }}>Filler removed</span>
                    )}
                    {pack.addMusic && (
                      <span style={{ fontSize: 11, padding: '2px 8px', borderRadius: 20, background: 'rgba(168,85,247,0.12)', color: '#a855f7' }}>Music</span>
                    )}
                    <span style={{ fontSize: 11, padding: '2px 8px', borderRadius: 20, background: 'rgba(251,146,60,0.12)', color: '#fb923c' }}>
                      {pack.maxSilenceGap * 1000}ms silence gap
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <button onClick={() => setStep(3)} disabled={!form.stylePackId}
              style={{ width: '100%', padding: '12px', borderRadius: 8, background: form.stylePackId ? 'var(--accent)' : 'var(--border)', color: '#fff', fontSize: 14, fontWeight: 600, border: 'none', cursor: form.stylePackId ? 'pointer' : 'not-allowed' }}>
              Continue →
            </button>
          </div>
        )}

        {/* STEP 3 — Sales Intensity + Summary */}
        {step === 3 && (
          <div>
            <h2 style={{ fontSize: 16, fontWeight: 700, color: 'var(--text)', marginTop: 0, marginBottom: 6 }}>🔥 Sales Intensity</h2>
            <p style={{ fontSize: 13, color: 'var(--text3)', marginBottom: 24 }}>How aggressive should the sales tone be?</p>
            <div style={{ marginBottom: 28 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                <span style={{ fontSize: 12, color: 'var(--text3)' }}>Soft & Natural</span>
                <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--accent)' }}>{salesLabels[form.salesIntensity]}</span>
                <span style={{ fontSize: 12, color: 'var(--text3)' }}>Aggressive</span>
              </div>
              <input type="range" min={1} max={5} value={form.salesIntensity}
                onChange={e => update('salesIntensity', Number(e.target.value))}
                style={{ width: '100%', accentColor: 'var(--accent)' }} />
            </div>

            {/* Summary */}
            <div style={{ background: 'var(--surface2)', borderRadius: 10, padding: 16, marginBottom: 24 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: 10 }}>Summary</div>
              {[
                ['Project', form.name],
                ['Product', form.productName],
                ['Style', selectedPack ? `${selectedPack.emoji} ${selectedPack.name}` : '—'],
                ['Target length', selectedPack ? `~${selectedPack.targetDuration}s` : '—'],
                ['Silence gap', selectedPack ? `${selectedPack.maxSilenceGap * 1000}ms` : '—'],
                ['Filler words', selectedPack?.removeFiller ? 'Removed' : 'Kept'],
                ['Sales intensity', salesLabels[form.salesIntensity]],
              ].map(([k, v]) => (
                <div key={k} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 6 }}>
                  <span style={{ color: 'var(--text3)' }}>{k}</span>
                  <span style={{ color: 'var(--text)', fontWeight: 500 }}>{v}</span>
                </div>
              ))}
            </div>

            <button onClick={handleCreate} disabled={loading} style={{
              width: '100%', padding: '13px', borderRadius: 8,
              background: 'linear-gradient(135deg, var(--accent), var(--purple))',
              color: '#fff', fontSize: 15, fontWeight: 700, border: 'none',
              cursor: loading ? 'wait' : 'pointer',
              boxShadow: '0 4px 16px rgba(91,140,255,0.4)', opacity: loading ? 0.8 : 1,
            }}>
              {loading ? '⏳ Creating...' : '🚀 Create Project & Upload Footage'}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
