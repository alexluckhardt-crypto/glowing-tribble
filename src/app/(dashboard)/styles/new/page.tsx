'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'

export default function NewStylePackPage() {
  const router = useRouter()
  const [form, setForm] = useState({ name: '', description: '' })
  const [files, setFiles] = useState<File[]>([])
  const [loading, setLoading] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')

  function handleFiles(incoming: FileList | null) {
    if (!incoming) return
    const valid = Array.from(incoming)
      .filter(f => f.type.startsWith('video/') || /\.(mp4|mov|avi|mkv|webm|m4v)$/i.test(f.name))
      .filter(f => f.size <= 150 * 1024 * 1024)
    setFiles(prev => [...prev, ...valid].slice(0, 3))
  }

  function fmtSize(bytes: number) {
    return bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(0)} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  }

  async function handleCreate() {
    if (!form.name.trim()) { setError('Please enter a pack name'); return }
    setLoading(true); setError(''); setStatus('Creating style pack...')

    try {
      // Step 1: Create the style pack record
      const createRes = await fetch('/api/style-packs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: form.name, description: form.description, exampleCount: files.length }),
      })
      const createData = await createRes.json()
      if (!createRes.ok) throw new Error(createData.error || 'Failed to create style pack')
      const packId = createData.data?.id || createData.id
      if (!packId) throw new Error('No pack ID returned')

      setStatus('🤖 Claude is analyzing your style...')

      // Step 2: Analyze with Claude (no video upload needed)
      const analyzeRes = await fetch(`/api/style-packs/${packId}/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          packName: form.name,
          packDescription: form.description,
          videoCount: files.length,
        }),
      })
      const analyzeData = await analyzeRes.json()
      if (!analyzeRes.ok) throw new Error(analyzeData.error || 'Analysis failed')

      setStatus('✅ Style pack ready!')
      setTimeout(() => router.push('/styles'), 1000)

    } catch (err: any) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{ padding: '32px 40px', maxWidth: 600 }}>
      <div style={{ marginBottom: 28 }}>
        <h1 style={{ fontSize: 22, fontWeight: 800, marginBottom: 6 }}>Create Style Pack</h1>
        <p style={{ fontSize: 13, color: 'var(--text3)' }}>Upload 1–3 example TikToks — AI will analyze the style automatically</p>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div>
          <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--text2)', display: 'block', marginBottom: 6 }}>Pack Name *</label>
          <input
            value={form.name}
            onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
            placeholder="e.g. High Energy Drops"
            style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', fontSize: 14, boxSizing: 'border-box' }}
          />
        </div>

        <div>
          <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--text2)', display: 'block', marginBottom: 6 }}>Description <span style={{ fontWeight: 400, color: 'var(--text3)' }}>(optional)</span></label>
          <input
            value={form.description}
            onChange={e => setForm(p => ({ ...p, description: e.target.value }))}
            placeholder="e.g. Fast cuts, bold captions, aggressive CTAs"
            style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', fontSize: 14, boxSizing: 'border-box' }}
          />
        </div>

        <div>
          <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--text2)', display: 'block', marginBottom: 6 }}>
            Example Videos <span style={{ fontWeight: 400, color: 'var(--text3)' }}>(optional — helps Claude understand your style better)</span>
          </label>
          <label style={{
            display: 'block', border: `2px dashed var(--border)`, borderRadius: 12,
            padding: '28px 20px', textAlign: 'center', cursor: 'pointer',
            background: 'var(--surface)', marginBottom: 10,
          }}>
            <input type="file" accept="video/*,.mov,.mp4" multiple style={{ display: 'none' }}
              onChange={e => handleFiles(e.target.files)} />
            <div style={{ fontSize: 32, marginBottom: 8 }}>🎬</div>
            <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text)', marginBottom: 4 }}>
              {files.length > 0 ? `Add more (${files.length}/3)` : 'Drop TikTok videos here'}
            </div>
            <div style={{ fontSize: 12, color: 'var(--text3)' }}>MP4 or MOV, up to 150MB each</div>
          </label>

          {files.map((f, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, marginBottom: 6 }}>
              <span style={{ fontSize: 20 }}>🎥</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.name}</div>
                <div style={{ fontSize: 11, color: 'var(--text3)' }}>{fmtSize(f.size)}</div>
              </div>
              <button onClick={() => setFiles(p => p.filter((_, j) => j !== i))}
                style={{ background: 'none', border: 'none', color: 'var(--text3)', cursor: 'pointer', fontSize: 16, padding: '0 4px' }}>×</button>
            </div>
          ))}
        </div>

        {error && (
          <div style={{ background: 'rgba(248,113,113,0.1)', border: '1px solid rgba(248,113,113,0.3)', borderRadius: 8, padding: '10px 14px', fontSize: 13, color: '#f87171' }}>
            ⚠️ {error}
          </div>
        )}

        {status && !error && (
          <div style={{ background: 'rgba(91,140,255,0.08)', border: '1px solid rgba(91,140,255,0.2)', borderRadius: 8, padding: '10px 14px', fontSize: 13, color: 'var(--accent)' }}>
            {status}
          </div>
        )}

        <button onClick={handleCreate} disabled={loading || !form.name.trim()} style={{
          padding: '13px', borderRadius: 10, fontSize: 15, fontWeight: 700, border: 'none',
          background: form.name.trim() && !loading ? 'linear-gradient(135deg, var(--accent), var(--purple))' : 'var(--border)',
          color: '#fff', cursor: form.name.trim() && !loading ? 'pointer' : 'not-allowed',
        }}>
          {loading ? status || 'Working...' : '✨ Create & Analyze Style Pack'}
        </button>
      </div>
    </div>
  )
}
