import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

export const maxDuration = 60

export async function POST(req: NextRequest) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

    if (!supabaseUrl?.startsWith('https://')) return NextResponse.json({ error: 'NEXT_PUBLIC_SUPABASE_URL missing or invalid' }, { status: 503 })
    if (!serviceKey) return NextResponse.json({ error: 'SUPABASE_SERVICE_ROLE_KEY missing' }, { status: 503 })

    const { fileName, fileType } = await req.json()
    const ext = (fileName?.split('.').pop() || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '')
    const path = `video-${Date.now()}.${ext}`
    const bucket = 'raw-footage'

    // Use service role client — bypasses ALL RLS policies
    const supabase = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false }
    })

    // Create a signed upload URL valid for 1 hour
    const { data, error } = await supabase.storage
      .from(bucket)
      .createSignedUploadUrl(path)

    if (error || !data) {
      // Fallback: return info for direct upload with auth header
      const publicUrl = `${supabaseUrl}/storage/v1/object/public/${bucket}/${path}`
      return NextResponse.json({
        method: 'direct',
        uploadUrl: `${supabaseUrl}/storage/v1/object/${bucket}/${path}`,
        authHeader: `Bearer ${serviceKey}`,
        publicUrl,
        path,
      })
    }

    const publicUrl = `${supabaseUrl}/storage/v1/object/public/${bucket}/${path}`
    return NextResponse.json({
      method: 'signed',
      uploadUrl: data.signedUrl,
      token: data.token,
      publicUrl,
      path,
    })

  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
