'use client'

import { SITE_URL } from '@/lib/site'

export default function StructuredData() {
  const schemaData = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': `${SITE_URL}/#website`,
        url: SITE_URL,
        name: 'Ethiopian Today',
        description: 'Ethiopian Birr exchange rates - official National Bank of Ethiopia rates and reported parallel-market rates, with sources and dates',
        potentialAction: {
          '@type': 'SearchAction',
          target: {
            '@type': 'EntryPoint',
            urlTemplate: `${SITE_URL}/?q={search_term_string}`,
          },
          'query-input': 'required name=search_term_string',
        },
      },
      {
        '@type': 'Organization',
        '@id': `${SITE_URL}/#organization`,
        name: 'Ethiopian Today',
        url: SITE_URL,
        logo: {
          '@type': 'ImageObject',
          inLanguage: 'en-US',
          '@id': `${SITE_URL}/#/schema/logo/image/`,
          url: `${SITE_URL}/favicon.svg`,
          contentUrl: `${SITE_URL}/favicon.svg`,
          width: 200,
          height: 200,
          caption: 'Ethiopian Today',
        },
        image: {
          '@id': `${SITE_URL}/#/schema/logo/image/`,
        },
        sameAs: ['https://twitter.com/ethiopiantoday'],
      },
      {
        '@type': 'WebPage',
        '@id': `${SITE_URL}/#webpage`,
        url: SITE_URL,
        name: 'Ethiopian Exchange Rates - Official (NBE) & Parallel Market Rates',
        isPartOf: {
          '@id': `${SITE_URL}/#website`,
        },
        inLanguage: 'en-US',
        description: 'Track Ethiopian Birr exchange rates including official National Bank of Ethiopia rates and reported parallel-market rates. Free currency converter and economic news.',
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${SITE_URL}/#breadcrumbs`,
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: 'Home',
            item: SITE_URL,
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: 'Exchange Rates',
            item: `${SITE_URL}/#rates`,
          },
          {
            '@type': 'ListItem',
            position: 3,
            name: 'Blog',
            item: `${SITE_URL}/blog`,
          },
        ],
      },
    ],
  }

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(schemaData) }}
    />
  )
}
