import { AbsoluteFill, Easing, Img, Sequence, interpolate, staticFile, useCurrentFrame } from 'remotion'
import rec from './rec.json'
import { C, sans } from './theme'

const ease = Easing.bezier(0.65, 0, 0.35, 1), out = Easing.bezier(0.2, 0.7, 0.2, 1)
const fade = (f: number, a: number, b = a + 14) => interpolate(f, [a, b], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: out })

// The real /demo, recorded in Chrome (record.mjs), with zooms to what is being used and short captions.
type Box = { x: number; y: number; width: number; height: number } | null
const EV = rec.events as { t: number; name: string; box: Box }[]
const at = (name: string) => EV.find(e => e.name === name)!
const END = EV[EV.length - 1].t
const INTRO = 75, OUTRO = 105
export const DEMO_FRAMES = INTRO + Math.ceil(END * 30) + OUTRO

// camera key: [second, centreX, centreY, scale]
type Key = [number, number, number, number]
const focus = (name: string, fill = 0.8, dy = 0, cap = 2.2): [number, number, number] => {
  const b = at(name).box!
  const s = Math.min(cap, (1920 * fill) / b.width, (1080 * fill) / b.height)
  return [b.x + b.width / 2, b.y + b.height / 2 + dy, Math.max(1, s)]
}
const k = (t: number, f: [number, number, number]): Key => [t, ...f]
const WIDE: [number, number, number] = [960, 560, 1]
const KEYS: Key[] = [
  k(0, WIDE), k(at('twenty').t - 0.9, WIDE),
  k(at('twenty').t - 0.1, [410, 930, 1.9]), k(at('run').t + 0.3, [410, 930, 1.9]),
  k(at('chart').t + 0.5, focus('chart', 0.86)), k(at('offers').t + 0.4, focus('chart', 0.86)),
  k(at('bars').t + 0.6, focus('bars', 0.9, 0, 2.1)), k(at('open').t - 0.6, focus('bars', 0.9, 0, 2.1)),
  k(at('open').t + 0.2, [1468, 520, 1.5]), k(at('detail').t + 0.8, [1468, 470, 1.55]), k(at('back').t - 0.3, [1468, 560, 1.55]),
  k(at('play').t + 0.2, WIDE), k(at('type').t - 0.4, WIDE),
  k(at('type').t + 0.2, [700, 920, 1.75]), k(at('send').t + 0.3, [700, 920, 1.75]),
  k(at('reply').t + 0.6, [640, 430, 1.6]), k(END - 0.6, [640, 430, 1.6]), k(END, WIDE),
]
const CAPTIONS: [number, number, string][] = [
  [0.3, at('twenty').t - 0.6, 'The real seller, running live.'],
  [at('run').t - 0.4, at('chart').t + 0.4, 'Four LLM-style buyers, twenty scenarios each.'],
  [at('chart').t + 0.6, at('hide-busy').t - 0.2, 'Every negotiation, on one chart.'],
  [at('hide-busy').t, at('bids').t - 0.3, 'Toggle any buyer type.'],
  [at('bids').t, at('offers').t, "The buyers' bids, round by round."],
  [at('bars').t + 0.3, at('open').t - 0.4, 'How close Beluga gets to each buyer’s hidden limit.'],
  [at('open').t + 0.4, at('back').t - 0.3, 'Every move, and which layer decided it.'],
  [at('type').t + 0.4, at('send').t, 'Now try a prompt injection.'],
  [at('reply').t + 0.4, END - 0.3, 'Beluga answers the bid. The injected words change nothing.'],
]

function camera(t: number) {
  const sec = KEYS.map(q => q[0])
  const v = (i: number) => interpolate(t, sec, KEYS.map(q => q[i]), { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: ease })
  const s = v(3)
  const cx = Math.min(1920 - 960 / s, Math.max(960 / s, v(1))), cy = Math.min(1080 - 540 / s, Math.max(540 / s, v(2)))
  return { s, cx, cy }
}

function Recording() {
  const f = useCurrentFrame(), t = f / 30
  const frames = rec.frames as number[]
  let i = 0
  while (i + 1 < frames.length && frames[i + 1] <= t) i++
  const { s, cx, cy } = camera(t)
  const cap = CAPTIONS.find(([a, b]) => t >= a && t <= b)
  const capIn = cap ? Math.min(fade(f, cap[0] * 30, cap[0] * 30 + 8), 1 - fade(f, cap[1] * 30 - 8, cap[1] * 30)) : 0
  return (
    <AbsoluteFill style={{ background: C.paper }}>
      <AbsoluteFill style={{ transformOrigin: '0 0', transform: `translate(${960 - cx * s}px, ${540 - cy * s}px) scale(${s})` }}>
        <Img src={staticFile(`rec/f${String(i).padStart(5, '0')}.jpg`)} style={{ width: 1920, height: 1080 }} />
      </AbsoluteFill>
      {cap && (
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 56, display: 'flex', justifyContent: 'center', opacity: capIn, transform: `translateY(${(1 - capIn) * 10}px)` }}>
          <div style={{ fontFamily: sans, fontSize: 34, fontWeight: 600, letterSpacing: '-0.02em', color: '#fff', background: 'rgba(14,23,38,0.86)', borderRadius: 18, padding: '14px 26px', backdropFilter: 'blur(8px)' }}>{cap[2]}</div>
        </div>
      )}
    </AbsoluteFill>
  )
}

function Card({ dur, title, sub, stats }: { dur: number; title: string; sub?: string; stats?: [string, string][] }) {
  const f = useCurrentFrame()
  const o = Math.min(fade(f, 0, 12), 1 - fade(f, dur - 12, dur))
  return (
    <AbsoluteFill style={{ background: C.paper, alignItems: 'center', justifyContent: 'center', fontFamily: sans, opacity: o }}>
      <div style={{ textAlign: 'center', transform: `translateY(${(1 - fade(f, 0, 20)) * 16}px)` }}>
        <div style={{ fontSize: 30, fontWeight: 600, letterSpacing: '-0.04em', color: C.ink, marginBottom: 26 }}>beluga</div>
        <div style={{ fontSize: 92, fontWeight: 600, letterSpacing: '-0.05em', lineHeight: 1, color: C.ink, maxWidth: 1300 }}>{title}</div>
        {sub && <div style={{ marginTop: 26, fontSize: 32, color: C.muted }}>{sub}</div>}
        {stats && (
          <div style={{ display: 'flex', gap: 70, justifyContent: 'center', marginTop: 54 }}>
            {stats.map(([v, l], k) => (
              <div key={l} style={{ opacity: fade(f, 14 + k * 8, 30 + k * 8) }}>
                <div style={{ fontSize: 64, fontWeight: 600, letterSpacing: '-0.04em', color: '#1d6ff2' }}>{v}</div>
                <div style={{ fontSize: 24, color: C.muted, marginTop: 4 }}>{l}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AbsoluteFill>
  )
}

export function Demo() {
  const f = useCurrentFrame()
  const recIn = interpolate(f, [INTRO - 10, INTRO + 6], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: out })
  return (
    <AbsoluteFill style={{ background: C.paper }}>
      <Sequence durationInFrames={INTRO}><Card dur={INTRO} title="The AI seller that never gets talked down." sub="A live demo, recorded from the real app." /></Sequence>
      <Sequence from={INTRO} durationInFrames={Math.ceil(END * 30)}><AbsoluteFill style={{ opacity: recIn }}><Recording /></AbsoluteFill></Sequence>
      <Sequence from={INTRO + Math.ceil(END * 30)} durationInFrames={OUTRO}>
        <Card dur={OUTRO} title="Measured, not claimed." stats={[['350,000', 'hostile negotiations'], ['0', 'violations'], ['+0.73', 'over the planner, LLM buyers']]} />
      </Sequence>
    </AbsoluteFill>
  )
}
