import Link from 'next/link'
import React from 'react'

import { longDate } from '@/lib/dates'
import type { Post } from '@/payload-types'

/** A card for each post, in the order given. */
export function PostList({ posts }: { posts: Post[] }) {
  return (
    <ul className="post-list">
      {posts.map((post) => (
        <li key={post.id}>
          <article>
            <div className="post-card-text">
              <h2>
                <Link href={`/${post.slug}`}>{post.title}</Link>
              </h2>
              {post.excerpt && <p>{post.excerpt}</p>}
              <Link
                className="read-more"
                href={`/${post.slug}`}
                aria-label={`Read more about ${post.title}`}
              >
                Read More »
              </Link>
            </div>
            <footer>
              {post.author && <span>{post.author}</span>}
              <time dateTime={post.date}>{longDate(post.date)}</time>
            </footer>
          </article>
        </li>
      ))}
    </ul>
  )
}
