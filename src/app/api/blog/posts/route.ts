import { NextRequest, NextResponse } from 'next/server';
import { getAllPosts, type BlogPost } from '@/lib/blog';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const category = searchParams.get('category');
    const limit = parseInt(searchParams.get('limit') || '10');
    const offset = parseInt(searchParams.get('offset') || '0');

    let posts: BlogPost[] = getAllPosts();

    // Filter by category if specified
    if (category && category !== 'All') {
      posts = posts.filter(post => post.category === category);
    }

    const total = posts.length;
    const paginatedPosts = posts.slice(offset, offset + limit);
    const hasMore = offset + limit < total;

    return NextResponse.json({
      posts: paginatedPosts,
      total,
      hasMore,
    });
  } catch (error) {
    console.error('Error fetching blog posts:', error);
    return NextResponse.json(
      { error: 'Failed to fetch blog posts' },
      { status: 500 }
    );
  }
}
