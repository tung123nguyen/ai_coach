import type { Metadata } from 'next'
import './globals.css'
import { Providers } from '@/components/providers'

export const metadata: Metadata = {
  title: 'Neuralearn - Học giao tiếp với AI',
  description:
    'Làm chủ kỹ năng giao tiếp với AI. Luyện tập tình huống thực tế với Coach luôn sẵn sàng và chuyển kỹ năng mềm ra đời thực.',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="vi">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
