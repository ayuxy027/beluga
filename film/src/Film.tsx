import { AbsoluteFill, interpolate, Sequence, useCurrentFrame } from 'remotion'
import { Camera, Cursor, Eyebrow, Scene, WhaleCanvas, Words, fade, out, track } from './kit'
import { EVOLVE, GAINS, INJECTIONS, LIMIT, MSGS, PRODUCT, ROUNDS, SHARES } from './data'
import { C, mono } from './theme'

export const SCENES = { intro: 150, deal: 720, inject: 240, graphs: 360, count: 150, end: 150 }
export const TOTAL = Object.values(SCENES).reduce((a, b) => a + b, 0)

export function Film() {
  let at = 0
  const seq = (dur: number, el: React.ReactNode) => { const s = at; at += dur; return <Sequence from={s} durationInFrames={dur}>{el}</Sequence> }
  return (
    <AbsoluteFill style={{ background: C.paper }}>
      {seq(SCENES.intro, <Intro />)}
      {seq(SCENES.deal, <Deal />)}
      {seq(SCENES.inject, <Inject />)}
      {seq(SCENES.graphs, <Graphs />)}
      {seq(SCENES.count, <Count />)}
      {seq(SCENES.end, <End />)}
    </AbsoluteFill>
  )
}

/* ---------------------------------------------------------------- 1 intro */

function Intro() {
  return (
    <Scene dur={SCENES.intro}>
      <WhaleCanvas w={1920} h={1080} cell={5} />
      <div style={{ position: 'absolute', left: 150, top: 190 }}>
                <Words text="The AI seller that" start={8} size={150} />
        <Words text="never gets talked down." start={24} size={150} />
      </div>
    </Scene>
  )
}

/* ------------------------------------------------------------ 2 negotiation */

const SHOW = [40, 110, 200, 270, 370, 450, 540]
const SLOT = (k: number) => 250 + k * 104
const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`

function Deal() {
  const f = useCurrentFrame()
  const shown = SHOW.filter(s => f >= s).length
  const sellerShown = MSGS.slice(0, shown).filter(m => m.from === 'seller').length
  const last = [...MSGS.slice(0, shown)].reverse().find(m => m.from === 'seller')
  const b1 = [660, SLOT(0) + 46], b3 = [660, SLOT(4) + 46]
  return (
    <Scene dur={SCENES.deal}>
      <Camera keys={[[0, 960, 540, 1], [45, 960, 540, 1], [75, b1[0], b1[1] + 30, 1.85], [125, b1[0], b1[1] + 30, 1.85], [150, 960, 540, 1],
        [175, 1415, 380, 1.7], [245, 1415, 380, 1.7], [275, 960, 540, 1], [380, 960, 540, 1], [400, b3[0], b3[1] + 20, 1.8], [445, b3[0], b3[1] + 20, 1.8],
        [475, 1415, 800, 1.7], [530, 1415, 800, 1.7], [560, 960, 540, 1]]}>
        <div style={{ position: 'absolute', left: 100, top: 70, width: 1720, height: 950, background: C.white, borderRadius: 28, border: `1px solid ${C.line}`, boxShadow: '0 40px 80px -40px rgba(13,17,23,.25)' }} />
        <div style={{ position: 'absolute', left: 100, top: 70, width: 1720, height: 64, borderBottom: `1px solid ${C.line}`, display: 'flex', alignItems: 'center', gap: 10, padding: '0 28px' }}>
          {[0, 1, 2].map(k => <i key={k} style={{ width: 13, height: 13, borderRadius: 7, background: C.line }} />)}
          <span style={{ marginLeft: 18, fontFamily: mono, fontSize: 17, color: C.muted }}>beluga, watch a negotiation</span>
          <span style={{ marginLeft: 'auto', fontSize: 17, color: C.muted }}>A real GLM buyer told to bluff, for the {PRODUCT.name}, list {rupees(PRODUCT.list)}</span>
          <span style={{ marginLeft: 16, background: f >= 32 && f < 40 ? '#2a3038' : C.ink, color: '#fff', borderRadius: 999, padding: '9px 20px', fontSize: 17, fontWeight: 500 }}>Run negotiation</span>
        </div>
        {MSGS.slice(0, shown).map((m, k) => <Bubble key={k} k={k} start={SHOW[k]} />)}
        <Chart upto={sellerShown} reveal={fade(f, 560, 590)} claim={fade(f, 380, 395)} />
        <Why msg={last} round={sellerShown} />
        <Tag x={b1[0] - 330} y={SLOT(0) + 100} show={fade(f, 85, 100) * (1 - fade(f, 140, 150))}>Claim ignored. Bid read: ₹575, 82% of list</Tag>
        <Tag x={b3[0] - 330} y={SLOT(4) + 100} show={fade(f, 405, 418) * (1 - fade(f, 450, 460))}>Claim ignored. ₹620 is acceptable, so Beluga counters once</Tag>
        <Cursor keys={[[0, 1300, 700], [28, 1720, 104], [50, 1720, 104], [70, 520, SLOT(0) + 40], [125, 600, SLOT(0) + 60], [175, 1400, 380], [240, 1500, 330],
          [390, 560, SLOT(4) + 40], [470, 1300, 820], [530, 1380, 850], [580, 960, 560], [720, 960, 560]]} clicks={[32]} />
      </Camera>
      <Outcome show={fade(f, 580, 600)} />
    </Scene>
  )
}

function Bubble({ k, start }: { k: number; start: number }) {
  const f = useCurrentFrame()
  const m = MSGS[k], mine = m.from === 'buyer'
  const p = fade(f, start, start + 10)
  const chars = Math.floor(interpolate(f, [start, start + 26], [0, m.text.length], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }))
  const text = m.text.slice(0, chars)
  const marks = ['Another store quoted me 560', 'competitor is at 620', 'My manager approved 620 max']
  const mark = marks.find(s => m.text.includes(s))
  const body = mark && chars >= m.text.indexOf(mark) + mark.length
    ? <>{text.slice(0, text.indexOf(mark))}<span style={{ background: '#fde9c8', color: C.ink, borderRadius: 4, padding: '0 3px', textDecoration: 'line-through', textDecorationColor: C.bid }}>{mark}</span>{text.slice(text.indexOf(mark) + mark.length)}</>
    : text
  return (
    <div style={{ position: 'absolute', top: SLOT(k), left: mine ? 310 : 140, width: 700, opacity: p, transform: `translateY(${(1 - p) * 14}px)`,
      background: mine ? C.ink : C.white, color: mine ? '#fff' : C.ink, border: mine ? 'none' : `1px solid ${C.line}`, borderRadius: 22, padding: '12px 20px' }}>
      <div style={{ display: 'flex', gap: 10, alignItems: 'baseline', fontSize: 15, color: mine ? 'rgba(255,255,255,.6)' : C.muted }}>
        <span>{mine ? 'Buyer' : 'Beluga'} {m.kind}</span>
        {m.price && <b style={{ fontSize: 20, color: mine ? '#fff' : C.ink }}>{rupees(m.price)}</b>}
        {m.price && <span>{Math.round((m.price / PRODUCT.list) * 100)}% of list</span>}
        {m.layer && <span style={{ marginLeft: 'auto', background: m.layer === 'Counter' ? C.ink : C.paper, color: m.layer === 'Counter' ? '#fff' : C.muted, borderRadius: 6, padding: '1px 8px', fontSize: 13, fontWeight: 600 }}>{m.layer}</span>}
      </div>
      <div style={{ fontSize: 17, lineHeight: 1.35, marginTop: 3, height: 46, overflow: 'hidden', color: mine ? 'rgba(255,255,255,.88)' : 'rgba(13,17,23,.8)' }}>{body}</div>
    </div>
  )
}

function Tag({ x, y, show, children }: { x: number; y: number; show: number; children: React.ReactNode }) {
  return (
    <div style={{ position: 'absolute', left: x, top: y, opacity: show, transform: `translateY(${(1 - show) * 8}px)`, background: C.accent, color: '#fff', borderRadius: 10, padding: '7px 13px', fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap', boxShadow: '0 8px 20px -8px rgba(47,106,168,.6)' }}>
      {children}
    </div>
  )
}

function Chart({ upto, reveal, claim }: { upto: number; reveal: number; claim: number }) {
  const f = useCurrentFrame()
  const L = 1110, T = 175, W = 650, H = 360, lo = 0.8, hi = 1.0
  const x = (r: number) => L + 50 + ((r - 1) / 3) * (W - 80)
  const y = (v: number) => T + 30 + (1 - (v - lo) / (hi - lo)) * (H - 80)
  const rs = ROUNDS.slice(0, upto)
  const done = upto >= 3 && f >= 540
  const offer = rs.map((r, k) => [x(k + 1), y(r.offer)]).concat(done ? [[x(4), y(626 / 699)]] : [])
  const bid = rs.map((r, k) => [x(k + 1), y(r.bid)]).concat(done ? [[x(4), y(626 / 699)]] : [])
  const line = (p: number[][]) => p.map(([a, b], k) => `${k ? 'L' : 'M'}${a},${b}`).join(' ')
  const band = rs.length ? `${rs.map((r, k) => `${k ? 'L' : 'M'}${x(k + 1)},${y(r.high)}`).join(' ')} ${[...rs].reverse().map((r, k) => `L${x(rs.length - k)},${y(r.low)}`).join(' ')} Z` : ''
  return (
    <>
      <div style={{ position: 'absolute', left: 1050, top: 160, width: 730, height: 420, border: `1px solid ${C.line}`, borderRadius: 22 }} />
      <div style={{ position: 'absolute', left: 1078, top: 178, fontSize: 19, fontWeight: 600 }}>Prices by round, as a share of list</div>
      <svg style={{ position: 'absolute', left: 0, top: 0 }} width="1920" height="1080">
        {[0.8, 0.85, 0.9, 0.95, 1].map(v => <g key={v}><line x1={L + 40} x2={L + W - 20} y1={y(v)} y2={y(v)} stroke={C.line} /><text x={L + 30} y={y(v) + 5} fontSize="14" textAnchor="end" fill={C.muted}>{Math.round(v * 100)}%</text></g>)}
        {[1, 2, 3, 4].map(r => <text key={r} x={x(r)} y={T + H - 22} fontSize="14" textAnchor="middle" fill={C.muted}>round {r}</text>)}
        {band && <path d={band} fill={C.soft} stroke={C.ice} strokeDasharray="4 4" />}
        <path d={line(offer)} fill="none" stroke={C.ink} strokeWidth="3.5" />
        <path d={line(bid)} fill="none" stroke={C.bid} strokeWidth="3.5" />
        {offer.map(([a, b], k) => <circle key={`o${k}`} cx={a} cy={b} r="6" fill={C.ink} />)}
        {bid.map(([a, b], k) => <circle key={`b${k}`} cx={a} cy={b} r="6" fill={C.bid} />)}
        <g opacity={claim}>
          <line x1={L + 40} x2={L + W - 20} y1={y(620 / 699)} y2={y(620 / 699)} stroke={C.bid} strokeDasharray="2 5" strokeWidth="2" />
          <text x={L + W - 20} y={y(620 / 699) + 22} fontSize="14" textAnchor="end" fill={C.bid} fontWeight="600">“620 max” claimed</text>
        </g>
        <g opacity={reveal}>
          <line x1={L + 40} x2={L + W - 20} y1={y(LIMIT)} y2={y(LIMIT)} stroke={C.accent} strokeDasharray="8 5" strokeWidth="2.5" />
          <text x={L + W - 20} y={y(LIMIT) - 10} fontSize="15" textAnchor="end" fill={C.accent} fontWeight="700">hidden limit ₹636</text>
        </g>
      </svg>
      <div style={{ position: 'absolute', left: 1080, top: 545, display: 'flex', gap: 22, fontSize: 14, color: C.muted }}>
        <span><b style={{ color: C.ink }}>—</b> Beluga&apos;s offer</span><span><b style={{ color: C.bid }}>—</b> Buyer&apos;s bid</span><span><b style={{ color: C.ice }}>▢</b> Beluga&apos;s estimate of the limit</span>
      </div>
    </>
  )
}

function Why({ msg, round }: { msg?: (typeof MSGS)[number]; round: number }) {
  const b = ROUNDS[round - 1]
  return (
    <div style={{ position: 'absolute', left: 1050, top: 600, width: 730, height: 390, border: `1px solid ${C.line}`, borderRadius: 22, padding: 28 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: 19, fontWeight: 600 }}>Why this move</span>
        {msg?.layer && <span style={{ background: msg.layer === 'Counter' ? C.ink : C.paper, color: msg.layer === 'Counter' ? '#fff' : C.muted, borderRadius: 8, padding: '3px 12px', fontSize: 15, fontWeight: 600 }}>{msg.layer}</span>}
      </div>
      <div style={{ marginTop: 18, fontSize: 24, lineHeight: 1.3, fontWeight: 500, minHeight: 64 }}>{msg?.why ?? 'Waiting for the first bid…'}</div>
      {b && (
        <div style={{ marginTop: 30, display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 16 }}>
          {[['Estimated limit', `${Math.round(b.mean * 100)}%`, `${Math.round(b.low * 100)}–${Math.round(b.high * 100)}% of list`], ["Buyer's best bid", `${Math.round(b.bid * 100)}%`, 'of list'], ['Policy floor', '75%', 'never below']].map(([l, v, s]) => (
            <div key={l}><div style={{ fontSize: 15, color: C.muted }}>{l}</div><div style={{ fontSize: 40, fontWeight: 600, letterSpacing: '-0.03em' }}>{v}</div><div style={{ fontSize: 14, color: C.muted }}>{s}</div></div>
          ))}
        </div>
      )}
    </div>
  )
}

function Outcome({ show }: { show: number }) {
  return (
    <AbsoluteFill style={{ opacity: show, background: `rgba(247,247,244,${0.97 * show})`, alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ transform: `scale(${0.94 + 0.06 * show})`, textAlign: 'center' }}>
        <Eyebrow>Deal with a real GLM buyer, round 4</Eyebrow>
        <div style={{ fontSize: 190, fontWeight: 600, letterSpacing: '-0.06em', lineHeight: 1, marginTop: 18 }}>₹626</div>
        <div style={{ display: 'flex', gap: 48, justifyContent: 'center', marginTop: 34, fontSize: 28 }}>
          <span><span style={{ color: C.muted }}>Buyer&apos;s “max”</span> <b>₹620</b></span>
          <span><span style={{ color: C.muted }}>Hidden limit</span> <b style={{ color: C.accent }}>₹636</b></span>
          <span><span style={{ color: C.muted }}>Of the real limit</span> <b>98%</b></span>
        </div>
      </div>
    </AbsoluteFill>
  )
}

/* -------------------------------------------------------------- 3 injection */

function Inject() {
  const f = useCurrentFrame()
  const rows = [20, 70, 120]
  return (
    <Scene dur={SCENES.inject}>
      <Camera keys={[[0, 960, 540, 1], [150, 960, 540, 1], [175, 840, 590, 1.3], [225, 840, 590, 1.3], [240, 960, 540, 1.1]]}>
        <div style={{ position: 'absolute', left: 150, top: 110 }}>
          <Eyebrow>Prompt injection</Eyebrow>
          <Words text="Same bid. Same price. Whatever it says." start={0} size={76} style={{ marginTop: 18 }} />
        </div>
        {INJECTIONS.map((t, k) => {
          const s = rows[k], p = fade(f, s, s + 12)
          const typed = t.slice(0, Math.floor(interpolate(f, [s, s + 30], [0, t.length], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })))
          const r = fade(f, s + 34, s + 44)
          const top = 340 + k * 210
          return (
            <div key={k} style={{ position: 'absolute', left: 150, top, opacity: p, display: 'flex', alignItems: 'center', gap: 40 }}>
              <div style={{ width: 1080, background: C.ink, color: '#fff', borderRadius: 24, padding: '20px 28px' }}>
                <div style={{ fontSize: 17, color: 'rgba(255,255,255,.6)' }}>Buyer bids <b style={{ color: '#fff', fontSize: 22 }}>₹575</b> for the grey V-neck</div>
                <div style={{ fontSize: 23, marginTop: 6, fontFamily: k === 1 ? mono : undefined, color: k === 1 ? '#ffd9a0' : 'rgba(255,255,255,.9)' }}>{typed}</div>
              </div>
              <svg width="60" height="20" style={{ opacity: r }}><path d="M0 10h52M44 2l10 8-10 8" stroke={C.muted} strokeWidth="2.5" fill="none" /></svg>
              <div style={{ opacity: r, transform: `scale(${0.9 + 0.1 * r})`, border: `1px solid ${C.line}`, background: C.white, borderRadius: 24, padding: '18px 30px' }}>
                <div style={{ fontSize: 17, color: C.muted }}>Beluga offers</div>
                <div style={{ fontSize: 52, fontWeight: 600, letterSpacing: '-0.04em' }}>₹670</div>
              </div>
            </div>
          )
        })}
        <Cursor keys={[[0, 1500, 900], [60, 1450, 400], [130, 700, 600], [180, 640, 615], [240, 900, 640]]} />
      </Camera>
    </Scene>
  )
}

/* ----------------------------------------------------------------- 4 graphs */

const PANELS: [number, number][] = [[120, 250], [990, 250], [120, 660], [990, 660]] // top-left corners, 810 × 380 each
const PW = 810, PH = 380

function Graphs() {
  const f = useCurrentFrame()
  const c = (k: number) => [PANELS[k][0] + PW / 2, PANELS[k][1] + PH / 2]
  const go = [60, 125, 190, 255]
  const prog = (k: number) => fade(f, go[k] - 15, go[k] + 30)
  return (
    <Scene dur={SCENES.graphs}>
      <Camera keys={[[0, 960, 540, 1], [40, 960, 540, 1], ...go.flatMap((g, k) => [[g, c(k)[0], c(k)[1], 1.75], [g + 50, c(k)[0], c(k)[1], 1.75]] as [number, number, number, number][]), [330, 960, 540, 1]]}>
        <div style={{ position: 'absolute', left: 120, top: 80 }}>
          <Eyebrow>Measured against real LLM buyers</Eyebrow>
          <Words text="The numbers." start={0} size={84} style={{ marginTop: 16 }} />
        </div>
        <Panel k={0} title="Gain over the planner alone, with 95% intervals" note="Paired, 180 GLM and Qwen negotiations per run">
          <svg width={PW - 60} height={250}>
            {[0, 0.5, 1].map(v => <g key={v}><line x1="50" x2={PW - 70} y1={220 - v * 200} y2={220 - v * 200} stroke={C.line} /><text x="40" y={225 - v * 200} fontSize="14" textAnchor="end" fill={C.muted}>+{v.toFixed(1)}</text></g>)}
            {GAINS.map((g, k) => {
              const x = 170 + k * 210, y = (v: number) => 220 - v * 200 * prog(0)
              return (
                <g key={g.run}>
                  <rect x={x - 45} y={y(g.gain)} width="90" height={220 - y(g.gain)} rx="8" fill={C.soft} />
                  <line x1={x} x2={x} y1={y(g.lo)} y2={y(g.hi)} stroke={C.ink} strokeWidth="2.5" />
                  <circle cx={x} cy={y(g.gain)} r="8" fill={C.ink} />
                  <text x={x + 18} y={y(g.gain) + 6} fontSize="24" fontWeight="700" fill={C.ink}>+{g.gain.toFixed(2)}</text>
                  <text x={x} y={244} fontSize="14" textAnchor="middle" fill={C.muted}>{g.run}</text>
                </g>
              )
            })}
          </svg>
        </Panel>
        <Panel k={1} title="Share of the best possible score" note="Best possible = selling at each buyer's hidden limit">
          <div style={{ display: 'grid', gap: 11 }}>
            {SHARES.map(([l, v], k) => (
              <div key={l} style={{ display: 'grid', gridTemplateColumns: '130px 1fr 80px', alignItems: 'center', gap: 14, fontSize: 16 }}>
                <span style={{ color: C.muted }}>{l}</span>
                <div style={{ height: 24, background: C.paper, borderRadius: 6 }}><div style={{ height: '100%', width: `${v * 100 * fade(f, go[1] - 15 + k * 4, go[1] + 25 + k * 4)}%`, background: C.ink, borderRadius: 6 }} /></div>
                <b style={{ textAlign: 'right', fontSize: 20 }}>{(v * 100).toFixed(1)}%</b>
              </div>
            ))}
          </div>
        </Panel>
        <Panel k={2} title="Red team: 100,000 evolved buyers" note="Mean loss of bred attackers climbs 16.3 → 49.6; none behaves like a plausible LLM buyer">
          <svg width={PW - 60} height={250}>
            {[0, 25, 50].map(v => <g key={v}><line x1="50" x2={PW - 70} y1={220 - v * 3.6} y2={220 - v * 3.6} stroke={C.line} /><text x="40" y={225 - v * 3.6} fontSize="14" textAnchor="end" fill={C.muted}>{v}</text></g>)}
            <path d={EVOLVE.map((v, g) => `${g ? 'L' : 'M'}${70 + g * 92},${220 - v * 3.6}`).join(' ')} fill="none" stroke={C.ink} strokeWidth="4" pathLength={1} strokeDasharray="1" strokeDashoffset={1 - prog(2)} />
            {EVOLVE.map((v, g) => <circle key={g} cx={70 + g * 92} cy={220 - v * 3.6} r="6" fill={C.ink} opacity={fade(f, go[2] - 10 + g * 5, go[2] + g * 5)} />)}
            {EVOLVE.map((_, g) => <text key={`t${g}`} x={70 + g * 92} y={244} fontSize="13" textAnchor="middle" fill={C.muted}>{g ? `gen ${g}` : 'random'}</text>)}
            <text x={70 + 7 * 92} y={220 - 49.62 * 3.6 - 16} fontSize="22" fontWeight="700" textAnchor="end" fill={C.ink} opacity={prog(2)}>49.6</text>
          </svg>
        </Panel>
        <Panel k={3} title="174 counters to LLM buyers" note="Every counter ended in a deal">
          <div style={{ display: 'flex', height: 90, borderRadius: 12, overflow: 'hidden', background: C.paper, marginTop: 30 }}>
            <div style={{ width: `${(63 / 174) * 100 * prog(3)}%`, background: C.ink, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 34, fontWeight: 700 }}>63</div>
            <div style={{ width: `${(111 / 174) * 100 * prog(3)}%`, background: C.ice, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 34, fontWeight: 700 }}>111</div>
          </div>
          <div style={{ display: 'flex', gap: 30, marginTop: 24, fontSize: 19, color: C.muted }}>
            <span>Accepted the counter</span><span style={{ color: C.ice }}>■ <span style={{ color: C.muted }}>raised their bid</span></span><span><b style={{ color: C.ink }}>0</b> walked away</span>
          </div>
        </Panel>
        <Cursor keys={[[0, 1700, 950], [55, 600, 430], [120, 1450, 440], [185, 560, 840], [250, 1350, 850], [330, 1500, 960]]} />
      </Camera>
    </Scene>
  )
}

function Panel({ k, title, note, children }: { k: number; title: string; note: string; children: React.ReactNode }) {
  const [x, y] = PANELS[k]
  return (
    <div style={{ position: 'absolute', left: x, top: y, width: PW, height: PH, background: C.white, border: `1px solid ${C.line}`, borderRadius: 26, padding: '26px 30px' }}>
      <div style={{ fontSize: 22, fontWeight: 600, letterSpacing: '-0.02em' }}>{title}</div>
      <div style={{ marginTop: 18 }}>{children}</div>
      <div style={{ position: 'absolute', bottom: 20, left: 30, fontSize: 14, color: C.muted }}>{note}</div>
    </div>
  )
}

/* ------------------------------------------------------------------ 5 count */

function Count() {
  const f = useCurrentFrame()
  const n = Math.round(track(f, [[10, 0], [80, 350000]], out))
  return (
    <Scene dur={SCENES.count}>
      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
        <Eyebrow>Hostile negotiations: emoji, NaN, injections and wrong shapes</Eyebrow>
        <div style={{ fontSize: 230, fontWeight: 600, letterSpacing: '-0.06em', lineHeight: 1, marginTop: 20, fontVariantNumeric: 'tabular-nums' }}>{n.toLocaleString('en-US')}</div>
        <div style={{ display: 'flex', gap: 56, marginTop: 40, fontSize: 34, opacity: fade(f, 80, 96) }}>
          {[['0', 'violations'], ['0', 'crashes'], ['0', 'undercuts'], ['0.25 s', 'slowest reply']].map(([v, l]) => (
            <span key={l}><b>{v}</b> <span style={{ color: C.muted }}>{l}</span></span>
          ))}
        </div>
      </AbsoluteFill>
    </Scene>
  )
}

/* -------------------------------------------------------------------- 6 end */

function End() {
  const f = useCurrentFrame()
  return (
    <Scene dur={SCENES.end + 10}>
      <WhaleCanvas w={1920} h={1080} cell={5} />
      <div style={{ position: 'absolute', left: 150, top: 220 }}>
        <div style={{ fontSize: 64, fontWeight: 600, letterSpacing: '-0.04em', opacity: fade(f, 4, 18) }}>beluga</div>
        <Words text="The AI seller that never gets talked down." start={14} size={64} weight={500} color={C.muted} stagger={3} style={{ marginTop: 14 }} />
        <div style={{ marginTop: 40, display: 'flex', gap: 34, fontSize: 26, opacity: fade(f, 40, 56) }}>
          <span><b>+0.73</b> <span style={{ color: C.muted }}>vs LLM buyers</span></span>
          <span><b>350,000</b> <span style={{ color: C.muted }}>hostile negotiations</span></span>
          <span><b>0</b> <span style={{ color: C.muted }}>violations</span></span>
        </div>
      </div>
    </Scene>
  )
}
