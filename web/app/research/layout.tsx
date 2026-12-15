import type { Metadata } from 'next'
import type { ReactNode } from 'react'

export const metadata: Metadata = {
  title: 'How Beluga was built and measured',
  description: 'The research behind Beluga: designs tested against LLM buyers, the evolutionary red team, and every measured result.',
}

export default function ResearchLayout({ children }: { children: ReactNode }) {
  return children
}
