import { TuyaContext } from '@tuya/tuya-connector-nodejs'
import { NextResponse } from 'next/server'

const contex = new TuyaContext({
  baseUrl: 'https://openapi-sg.iotbing.com',
  accessKey: 'ssuq39snv3848rgnacva',
  secretKey: '155abe6ff8bc45809eb1e8474c4e6277',
})

export async function POST(req: Request) {
  try {
    const { deviceId, commands } = await req.json()
    if (!deviceId || !commands) {
      return NextResponse.json(
        { error: 'deviceId and commands are required' },
        { status: 400 }
      )
    }

    console.log('deviceId, commands', deviceId, commands)

    const result = await contex.request({
      path: `/v1.0/iot-03/devices/${deviceId}/commands`,
      method: 'POST',
      body: { commands },
    })
    console.log(result)

    return NextResponse.json({ result })
  } catch (err: any) {
    console.error('Tuya API error', err)
    return NextResponse.json(
      { error: err.message || 'Tuya request failed' },
      { status: 500 }
    )
  }
}

export async function GET() {
  return NextResponse.json({ error: 'Method Not Allowed' }, { status: 405 })
}
