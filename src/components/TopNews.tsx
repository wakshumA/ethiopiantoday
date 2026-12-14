'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';

interface NewsItem {
  id: string;
  title: string;
  link: string;
  source: string;
  publishedAt: string;
  thumbnail?: string;
  summary?: string;
  category?: string;
  relatedIds?: string[];
}

export default function TopNews() {
  const [news, setNews] = useState<NewsItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [category, setCategory] = useState('All');

  const loadNews = async () => {
    try {
      const response = await fetch('/api/news/top');
      
      if (!response.ok) {
        throw new Error('Failed to fetch news');
      }
      
      const data = await response.json();
      
      // API returns { items: [...], cached: true }
      if (data.items && Array.isArray(data.items)) {
        setNews(data.items.slice(0, 30));
      } else {
        setError('No news data available');
      }
    } catch (err) {
      setError('Failed to load news');
      console.error('Error fetching news:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchNews = () => {
    setLoading(true);
    setError(null);
    return loadNews();
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial data load
    loadNews();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffInHours = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60));
    
    if (diffInHours < 1) {
      const diffInMinutes = Math.floor((now.getTime() - date.getTime()) / (1000 * 60));
      return `${diffInMinutes} minute${diffInMinutes !== 1 ? 's' : ''} ago`;
    } else if (diffInHours < 24) {
      return `${diffInHours} hour${diffInHours !== 1 ? 's' : ''} ago`;
    } else if (diffInHours < 48) {
      return 'Yesterday';
    } else {
      return date.toLocaleDateString('en-US', { 
        month: 'short', 
        day: 'numeric', 
        year: 'numeric' 
      });
    }
  };

  const truncateText = (text: string, maxLength: number) => {
    if (text.length <= maxLength) return text;
    return text.substring(0, maxLength).trim() + '...';
  };

  const categories = ['All', ...Array.from(new Set(news.map((n) => n.category).filter(Boolean) as string[]))];
  const visible = (category === 'All' ? news : news.filter((n) => n.category === category)).slice(0, 9);
  const byId = new Map(news.map((n) => [n.id, n]));

  if (loading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
        {[...Array(6)].map((_, i) => (
          <div key={i} className="stagger-item animate-pulse border border-gray-200 dark:border-gray-800 rounded-xl overflow-hidden bg-white dark:bg-gray-900">
            <div className="h-40 sm:h-48 bg-gray-200 dark:bg-gray-700 skeleton-loading"></div>
            <div className="p-4 sm:p-6 space-y-4">
              <div className="h-5 bg-gray-200 dark:bg-gray-700 skeleton-loading rounded w-3/4"></div>
              <div className="h-3 bg-gray-200 dark:bg-gray-700 skeleton-loading rounded w-full"></div>
              <div className="h-3 bg-gray-200 dark:bg-gray-700 skeleton-loading rounded w-5/6"></div>
              <div className="h-3 bg-gray-200 dark:bg-gray-700 skeleton-loading rounded w-1/4 mt-4"></div>
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-center py-12">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-red-100 dark:bg-red-900/20 mb-4">
          <svg className="w-8 h-8 text-red-600 dark:text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </div>
        <p className="text-gray-600 dark:text-gray-400">{error}</p>
        <button
          onClick={fetchNews}
          className="mt-4 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
        >
          Try Again
        </button>
      </div>
    );
  }

  if (news.length === 0) {
    return (
      <div className="text-center py-12">
        <p className="text-gray-600 dark:text-gray-400">No news available at the moment.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-4 sm:p-6 rounded-2xl bg-gradient-to-br from-white via-amber-50/50 to-orange-50/50 dark:from-slate-800 dark:via-slate-700/70 dark:to-slate-700/50 shadow-[0_4px_20px_rgba(0,0,0,0.06)] ring-1 ring-amber-200/30 dark:ring-slate-700/50">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="News categories">
        {categories.map((c) => (
          <button
            key={c}
            role="tab"
            aria-selected={category === c}
            onClick={() => setCategory(c)}
            className={`px-3 py-1 rounded-full text-xs sm:text-sm font-medium border transition-colors ${
              category === c
                ? 'bg-blue-600 text-white border-blue-600'
                : 'bg-white/70 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-600 hover:border-blue-400'
            }`}
          >
            {c}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
        {visible.map((item, index) => (
          <article
            key={item.id}
            className="stagger-item group bg-gradient-to-br from-white via-blue-50/50 to-indigo-50/50 dark:from-slate-700 dark:via-slate-700/80 dark:to-slate-700/60 rounded-xl overflow-hidden border border-blue-200/40 dark:border-slate-600/50 shadow-[0_4px_20px_rgba(0,0,0,0.06)] hover:shadow-[0_16px_40px_rgba(0,0,0,0.10)] transition-all duration-300 hover:-translate-y-1"
            style={{ animationDelay: `${index * 0.1}s` }}
          >
            {item.thumbnail && (
              <div className="relative w-full h-40 sm:h-48 bg-gray-200 dark:bg-gray-800 overflow-hidden">
                <img
                  src={item.thumbnail}
                  alt=""
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  loading="lazy"
                />
              </div>
            )}
            <div className="p-4 sm:p-6 space-y-3">
              <div className="flex items-center justify-between gap-2 text-xs">
                {item.category && (
                  <span className="px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 font-medium">
                    {item.category}
                  </span>
                )}
                <time dateTime={item.publishedAt} className="text-gray-500 dark:text-gray-400">
                  {formatDate(item.publishedAt)}
                </time>
              </div>
              <h3 className="font-semibold text-base sm:text-lg text-gray-900 dark:text-gray-100 line-clamp-3">
                <a
                  href={item.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                >
                  {item.title}
                </a>
              </h3>
              {item.summary && (
                <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-400 line-clamp-3">
                  {truncateText(item.summary, 200)}
                </p>
              )}
              <div className="text-xs text-gray-500 dark:text-gray-400 pt-3 border-t border-gray-100 dark:border-gray-800">
                Source:{' '}
                <a href={item.link} target="_blank" rel="noopener noreferrer" className="font-medium underline-offset-2 hover:underline">
                  {item.source}
                </a>
              </div>
              {item.relatedIds && item.relatedIds.length > 0 && (
                <div className="text-xs space-y-1">
                  <span className="font-medium text-gray-600 dark:text-gray-300">Related:</span>
                  <ul className="space-y-0.5">
                    {item.relatedIds.map((rid) => {
                      const rel = byId.get(rid);
                      return rel ? (
                        <li key={rid}>
                          <a href={rel.link} target="_blank" rel="noopener noreferrer" className="text-blue-600 dark:text-blue-400 hover:underline line-clamp-1">
                            {rel.title} <span className="text-gray-500">({rel.source})</span>
                          </a>
                        </li>
                      ) : null;
                    })}
                  </ul>
                </div>
              )}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
