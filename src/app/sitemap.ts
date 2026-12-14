import { MetadataRoute } from 'next'
import { getAllPosts } from '@/lib/blog'
import { INDICATORS } from '@/lib/economy'
import { NEWS_SECTIONS } from '@/lib/news-sections'

// Articles published from the admin studio appear after the next regeneration.
export const revalidate = 3600

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://ethiopiantoday.com'
  const lastModified = new Date().toISOString().split('T')[0]

  const sectionEntries: MetadataRoute.Sitemap = NEWS_SECTIONS.map((s) => ({
    url: `${baseUrl}/${s.slug}`,
    lastModified,
    changeFrequency: 'hourly',
    priority: 0.8,
  }))

  const indicatorEntries: MetadataRoute.Sitemap = INDICATORS.map((i) => ({
    url: `${baseUrl}/economy/${i.slug}`,
    lastModified,
    changeFrequency: 'monthly',
    priority: 0.6,
  }))

  const postEntries: MetadataRoute.Sitemap = getAllPosts().map((post) => ({
    url: `${baseUrl}/blog/${post.id}`,
    lastModified: post.date,
    changeFrequency: 'monthly',
    priority: 0.7,
  }))

  return [
    {
      url: baseUrl,
      lastModified,
      changeFrequency: 'hourly',
      priority: 1.0,
    },
    {
      url: `${baseUrl}/about`,
      lastModified,
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/calculator`,
      lastModified,
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/budget-planner`,
      lastModified,
      changeFrequency: 'monthly',
      priority: 0.7,
    },
    {
      url: `${baseUrl}/exchange-rates`,
      lastModified,
      changeFrequency: 'daily',
      priority: 0.9,
    },
    {
      url: `${baseUrl}/blog`,
      lastModified,
      changeFrequency: 'daily',
      priority: 0.9,
    },
    {
      url: `${baseUrl}/contact`,
      lastModified,
      changeFrequency: 'monthly',
      priority: 0.5,
    },
    {
      url: `${baseUrl}/privacy`,
      lastModified,
      changeFrequency: 'yearly',
      priority: 0.3,
    },
    {
      url: `${baseUrl}/terms`,
      lastModified,
      changeFrequency: 'yearly',
      priority: 0.3,
    },
    ...sectionEntries,
    ...indicatorEntries,
    ...postEntries,
  ]
}
