import './globals.css'
import type { Metadata, Viewport } from 'next'
import { Inter } from 'next/font/google'
import Script from 'next/script'
import Providers from '@/components/Providers'
import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import Background from '@/components/Background'
import StructuredData from '@/components/StructuredData'
import { SITE_URL } from '@/lib/site'

const inter = Inter({ subsets: ['latin'] })

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
}

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: 'Ethiopian Exchange Rates - Latest Official (NBE) & Parallel Rates | Ethiopian Today',
  description: 'Latest Ethiopian Birr exchange rates - official National Bank of Ethiopia (NBE) rates and reported parallel-market rates, each with its source and date. Compare USD, EUR, GBP to ETB with history charts, a currency converter, and economic news.',
  keywords: ['Ethiopian Birr', 'exchange rates', 'ETB', 'black market exchange rate', 'parallel market rate', 'USD to ETB', 'currency converter', 'NBE official rate', 'Ethiopian economic news', 'birr exchange', 'Ethiopia currency'],
  authors: [{ name: 'Ethiopian Today' }],
  creator: 'Ethiopian Today',
  publisher: 'Ethiopian Today',
  openGraph: {
    type: 'website',
    locale: 'en_US',
    url: SITE_URL,
    title: 'Ethiopian Exchange Rates - Official (NBE) & Parallel Market Rates',
    description: 'Track official and reported parallel-market Birr exchange rates with source dates, history charts, and economic news. Free currency converter.',
    images: [
      {
        url: `${SITE_URL}/og-image.png`,
        width: 1200,
        height: 630,
        alt: 'Ethiopian Exchange Rates'
      }
    ]
  },
  formatDetection: {
    email: false,
    telephone: false,
    address: false,
  },
  icons: {
    icon: [
      { url: '/favicon.svg', type: 'image/svg+xml' },
      { url: '/favicon.svg', sizes: 'any' }
    ],
    apple: '/favicon.svg',
    shortcut: '/favicon.svg',
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-snippet': -1,
      'max-image-preview': 'large',
      'max-video-preview': -1,
    },
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Ethiopian Today - Exchange Rates & Economic News',
    description: 'Latest Ethiopian Birr exchange rates, with sources and dates, and economic news.',
    images: [`${SITE_URL}/og-image.png`],
  },
  alternates: {
    canonical: SITE_URL,
    types: { 'application/rss+xml': '/feed.xml' },
  },
  verification: {
    google: 'ijpd3aQPcwAREnM3fjQKc1LcqjsMiylF2-sGGuFymCE',
  },
  other: {
    'google-adsense-account': 'ca-pub-9561015604678968',
  },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <StructuredData />
        {/* Google Analytics */}
        <Script
          async
          src="https://www.googletagmanager.com/gtag/js?id=G-5H2QCHLMTT"
          strategy="afterInteractive"
        />
        <Script
          id="google-analytics"
          strategy="afterInteractive"
          dangerouslySetInnerHTML={{
            __html: `
              window.dataLayer = window.dataLayer || [];
              function gtag(){dataLayer.push(arguments);}
              gtag('js', new Date());
              gtag('config', 'G-5H2QCHLMTT');
            `,
          }}
        />
        {/* Google AdSense */}
        <Script
          async
          src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-9561015604678968"
          crossOrigin="anonymous"
          strategy="afterInteractive"
        />
        <Script
          id="adsense-init"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{
            __html: `
              window.adsbygoogle = window.adsbygoogle || [];
            `,
          }}
        />
      </head>
      <body className={inter.className}>
        <Providers>
          <Background />
          <Navbar />
          <main className="w-full px-4 sm:px-6 lg:px-8 xl:px-12 2xl:px-16 py-6 min-h-screen max-w-[1920px] mx-auto">
            {children}
          </main>
          <Footer />
        </Providers>
      </body>
    </html>
  )
}
