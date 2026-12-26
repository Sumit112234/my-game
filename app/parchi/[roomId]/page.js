import ParchiRoom from '@/components/parchi/room'

export const metadata = {
  title: '16 Parchi Table — GameHub',
  description: 'Your live 16 Parchi table: pass chits, track the turn, and claim the win.',
}

export default async function ParchiRoomPage({ params }) {
  const { roomId } = await params
  const code = decodeURIComponent(String(roomId || '')).trim().toUpperCase()
  return <ParchiRoom roomId={code} />
}
