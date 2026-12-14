import { loadFont } from '@remotion/google-fonts/Geist'
import { loadFont as loadMono } from '@remotion/google-fonts/GeistMono'

export const sans = loadFont('normal', { weights: ['400', '500', '600', '700'], subsets: ['latin'] }).fontFamily
export const mono = loadMono('normal', { weights: ['400', '500'], subsets: ['latin'] }).fontFamily

export const C = {
  paper: '#f7f7f4', white: '#ffffff', ink: '#0d1117', muted: '#6a7078', line: '#e6e4de',
  accent: '#2f6aa8', soft: '#e9f0f7', ice: '#7ea6cf', bid: '#c47a12', good: '#1d8a5b',
}
export const FPS = 30
