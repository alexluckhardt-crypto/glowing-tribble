'use client'
import { useRouter } from 'next/navigation'
import { STYLE_PACKS } from '@/lib/stylePacks'

export default function StyleLibraryPage() {
  const router = useRouter()

  return (
    <div style={{ padding: '32px 40px', maxWidth: 700 }}>
      <h1 style={{ fontSize: 24, fontWeight: 700, color: 'var(--text)', margin: '0 0 4px' }}>Edit Styles</h1>
      <p style={{ fontSize: 14, color: 'var(--text3)', marginBottom: 28 }}>
        5 proven edit styles — each one controls exactly how your video gets cut, paced, and captioned.
      </p>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {STYLE_PACKS.map(pack => (
          <div key={pack.id} style={{
            background: 'var(--surface)', border: '1px solid var(--border)',
            borderRadius: 14, padding: 24,
          }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <span style={{ fontSize: 28 }}>{pack.emoji}</span>
                <div>
                  <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--text)' }}>{pack.name}</div>
                  <div style={{ fontSize: 12, color: 'var(--text3)' }}>{pack.paceLabel} · ~{pack.targetDuration}s</div>
                </div>
              </div>
              <button
                onClick={() => router.push(`/projects/new`)}
                style={{
                  padding: '7px 16px', borderRadius: 8, fontSize: 13, fontWeight: 600,
                  background: 'var(--accent)', color: '#fff', border: 'none', cursor: 'pointer',
                }}>
                Use this →
              </button>
            </div>

            <p style={{ fontSize: 13, color: 'var(--text2)', margin: '0 0 14px' }}>{pack.description}</p>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 14 }}>
              {[
                ['Silence gap', `${pack.maxSilenceGap * 1000}ms max`],
                ['Target length', `${pack.targetDuration}–${pack.maxDuration}s`],
                ['Filler words', pack.removeFiller ? `Removed (${pack.fillerWords.length} words)` : 'Kept natural'],
                ['Repeat lines', pack.removeRepeats ? 'Removed' : 'Kept'],
                ['Music', pack.addMusic ? 'Added' : 'Original audio only'],
                ['Captions', pack.captionStyle === 'bold_center' ? 'Bold center' : 'Bottom third'],
              ].map(([label, value]) => (
                <div key={label} style={{
                  background: 'var(--surface2)', borderRadius: 8, padding: '8px 12px',
                  fontSize: 12,
                }}>
                  <div style={{ color: 'var(--text3)', marginBottom: 2 }}>{label}</div>
                  <div style={{ color: 'var(--text)', fontWeight: 600 }}>{value}</div>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {pack.tags.map(tag => (
                <span key={tag} style={{ fontSize: 11, padding: '2px 8px', borderRadius: 20, background: 'rgba(91,140,255,0.12)', color: 'var(--accent)' }}>{tag}</span>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
