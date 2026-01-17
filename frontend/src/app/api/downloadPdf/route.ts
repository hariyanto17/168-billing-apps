import { pdfBuffer } from '@/utils/pdfBuffer'
import { NextResponse } from 'next/server'

export async function POST(req: Request) {
  const body = (await req.json()) as any
  console.log('req', await body)

  const buffer = await pdfBuffer(body)

  return new NextResponse(buffer as any, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'attachment; filename="kontrak-kerja.pdf"',
    },
  })
}
