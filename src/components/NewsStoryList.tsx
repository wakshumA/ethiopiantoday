import type { NewsItem } from '@/lib/news'

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' })

export default function NewsStoryList({ items, empty }: { items: NewsItem[]; empty?: string }) {
  if (items.length === 0) {
    return (
      <p className="py-12 text-center text-slate-600 dark:text-slate-400">
        {empty ?? 'No recent stories from our sources in this section. Please check back later.'}
      </p>
    )
  }
  return (
    <ul className="space-y-4">
      {items.map((item) => (
        <li
          key={item.id}
          className="rounded-xl bg-white dark:bg-slate-800 ring-1 ring-slate-200 dark:ring-slate-700 p-4 sm:p-5 space-y-2"
        >
          <div className="flex items-center gap-2 text-xs">
            <span className="px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 font-medium">
              {item.category}
            </span>
            <time dateTime={item.publishedAt} className="text-slate-500 dark:text-slate-400">
              {formatDate(item.publishedAt)}
            </time>
          </div>
          <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
            <a href={item.link} target="_blank" rel="noopener noreferrer" className="hover:text-blue-600 dark:hover:text-blue-400">
              {item.title}
            </a>
          </h3>
          {item.summary && <p className="text-sm text-slate-600 dark:text-slate-400">{item.summary}</p>}
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Source:{' '}
            <a href={item.link} target="_blank" rel="noopener noreferrer" className="font-medium hover:underline">
              {item.source}
            </a>
          </p>
        </li>
      ))}
    </ul>
  )
}
