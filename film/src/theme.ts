import { loadFont } from '@remotion/google-fonts/Geist'
import { loadFont as loadMono } from '@remotion/google-fonts/GeistMono'
import { loadFont as loadSerif } from '@remotion/google-fonts/STIXTwoText'
import { loadFont as loadHand } from '@remotion/google-fonts/Caveat'
import { loadFont as loadDisplay } from '@remotion/google-fonts/InstrumentSerif'

export const sans = loadFont('normal', { weights: ['500', '600', '700', '800', '900'], subsets: ['latin'] }).fontFamily
export const mono = loadMono('normal', { weights: ['500', '700'], subsets: ['latin'] }).fontFamily
export const serif = loadSerif('normal', { weights: ['400', '600', '700'], subsets: ['latin'] }).fontFamily
loadSerif('italic', { weights: ['400', '600'], subsets: ['latin'] })
export const hand = loadHand('normal', { weights: ['700'], subsets: ['latin'] }).fontFamily
export const display = loadDisplay('italic', { weights: ['400'], subsets: ['latin'] }).fontFamily
export const emoji = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif'

export const C = {
  paper: '#f6f8fb', white: '#ffffff', ink: '#0e1726', navy: '#0b1f4d', muted: '#5a6678',
  blue: '#1d6ff2', violet: '#6d3bf5', sky: '#cfe0ff', lemon: '#ffe14d', pink: '#ff5fa2', mint: '#3ddc97', orange: '#ff8a3d',
}
