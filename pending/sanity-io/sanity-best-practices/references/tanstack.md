---
title: TanStack Start & Sanity Integration Rules
description: Integration guide for TanStack Start (including Cloudflare Workers and Lovable), covering server functions, per-request env vars, Live Content API, TanStack Query, CORS security, Portable Text, images, and Visual Editing.
---

# TanStack Start & Sanity Integration Rules

TanStack Start is isomorphic by default: route `loader` functions run on the server during SSR and in the browser on client-side navigation. Keep server-only Sanity logic inside `createServerFn` handlers and `*.server.ts` files, and keep public config client-safe.

## 1. Setup & Packages

No TanStack-specific Sanity adapter package is required. Install the standard Sanity packages directly:

```bash
npm install @sanity/client @sanity/image-url @portabletext/react groq
```

Add these **only** if the project needs Draft Mode and Visual Editing (Presentation Tool):

```bash
npm install @sanity/visual-editing @sanity/preview-url-secret
```

## 2. Environment Variables & Runtime Boundaries

TanStack Start runs on Vite and commonly deploys to edge SSR runtimes such as **Cloudflare Workers** (including **Lovable**). Two rules prevent the most common production bugs:

1. **Split publishable values from secrets.**
   - **Publishable** (`VITE_SANITY_PROJECT_ID`, `VITE_SANITY_DATASET`, `VITE_SANITY_API_VERSION`, optional `VITE_SANITY_STUDIO_URL` without a trailing slash): prefix with `VITE_` and read via **static dot notation** (`import.meta.env.VITE_*`), never bracket notation (`import.meta.env['VITE_*']`), so Vite statically replaces individual keys instead of inlining the entire `import.meta.env` object.
   - **Secrets** (`SANITY_API_READ_TOKEN`): keep **unprefixed** and read via `process.env` **only inside server-only code**. Never prefix a token with `VITE_`, store tokens in Sanity documents, or export them from a client-reachable module. A Viewer token can read drafts and export whole datasets, so it is never safe to expose to browsers. See the `security` rule.
   - **Public published datasets need zero token.** Do not require `SANITY_API_READ_TOKEN` for public published reads (`perspective: 'published'`, `useCdn: true`); only require it for private datasets or Draft Mode / Visual Editing.
2. **Read `process.env` per-request, never at module scope.**
   On Cloudflare Workers and Lovable, secrets are injected at request time — top-level `process.env.SANITY_API_READ_TOKEN` evaluates to `undefined` even on the server. Always read `process.env` inside `.handler()` or server route handlers.

```bash
# .env (publishable values only — safe to commit)
VITE_SANITY_PROJECT_ID=your-project-id
VITE_SANITY_DATASET=production
VITE_SANITY_API_VERSION=2026-05-15
VITE_SANITY_STUDIO_URL=https://your-studio.sanity.studio

# .env.local or host Secrets (only for private datasets or Draft Mode — server-only)
# SANITY_API_READ_TOKEN=sk...
```

> **Lovable / hosted builders:** Define `VITE_SANITY_*` in committed `.env` (do **not** add `.env` to `.gitignore`, and do **not** put `VITE_*` keys in Lovable Secrets). Store `SANITY_API_READ_TOKEN` in Secrets only when private datasets or Draft Mode are needed.

## 3. Core Sanity Files

### `src/sanity/lib/api.ts` — client-safe config

Use static dot-notation `import.meta.env.VITE_*` references with a `process.env` fallback for server runtimes, and strip any trailing slash from `studioUrl`:

```ts
export function getSanityConfig() {
  const projectId =
    import.meta.env.VITE_SANITY_PROJECT_ID ||
    (typeof process !== 'undefined' ? process.env.VITE_SANITY_PROJECT_ID : undefined) ||
    ''
  const dataset =
    import.meta.env.VITE_SANITY_DATASET ||
    (typeof process !== 'undefined' ? process.env.VITE_SANITY_DATASET : undefined) ||
    'production'
  const apiVersion =
    import.meta.env.VITE_SANITY_API_VERSION ||
    (typeof process !== 'undefined' ? process.env.VITE_SANITY_API_VERSION : undefined) ||
    '2026-05-15'
  const studioUrl = (
    import.meta.env.VITE_SANITY_STUDIO_URL ||
    (typeof process !== 'undefined' ? process.env.VITE_SANITY_STUDIO_URL : undefined) ||
    ''
  ).replace(/\/+$/, '')

  return {
    projectId,
    dataset,
    apiVersion,
    studioUrl,
    isConfigured: /^[a-z0-9-]+$/i.test(projectId),
  }
}
```

### `src/sanity/lib/client.ts` — public browser-safe client

Safe for both server cloning (`client.withConfig(...)`) and browser-side Live Content API subscriptions, without throwing if `VITE_SANITY_PROJECT_ID` is not set yet during initial boot:

```ts
import {createClient} from '@sanity/client'
import {getSanityConfig} from './api'

const {projectId, dataset, apiVersion, studioUrl} = getSanityConfig()

export const client = createClient({
  projectId: projectId || 'placeholder',
  dataset,
  apiVersion,
  useCdn: true,
  perspective: 'published',
  stega: {studioUrl},
})
```

### `src/sanity/lib/fetch.server.ts` — per-request server fetch

```ts
import type {ClientPerspective, ClientReturn, QueryParams, SyncTag} from '@sanity/client'
import {getSanityConfig} from './api'
import {client} from './client'

export type SanityFetchResult<QueryString extends string> = {
  data: ClientReturn<QueryString, unknown>
  tags: SyncTag[]
}

export async function sanityFetch<const QueryString extends string>({
  query,
  params = {},
  lastLiveEventId,
  draftMode = false,
}: {
  query: QueryString
  params?: QueryParams
  lastLiveEventId?: string
  draftMode?: boolean
}): Promise<SanityFetchResult<QueryString>> {
  const {projectId, dataset, apiVersion, studioUrl, isConfigured} = getSanityConfig()
  if (!isConfigured) {
    return {data: null as ClientReturn<QueryString, unknown>, tags: []}
  }

  // Read token per-request (never at module scope)
  const token =
    typeof process !== 'undefined' ? process.env.SANITY_API_READ_TOKEN : undefined
  const useDrafts = draftMode && Boolean(token)
  const perspective: ClientPerspective = useDrafts ? 'drafts' : 'published'

  const requestClient = client.withConfig({
    projectId,
    dataset,
    apiVersion,
    token: token || undefined,
    useCdn: !useDrafts,
    perspective,
    stega: {
      enabled: useDrafts && Boolean(studioUrl),
      studioUrl,
    },
  })

  const {result, syncTags} = await requestClient.fetch(query, params, {
    filterResponse: false,
    lastLiveEventId: useDrafts ? undefined : lastLiveEventId,
  })

  return {data: result, tags: syncTags ?? []}
}
```

### `src/sanity/lib/image.ts` — image URL builder

Use the named `createImageUrlBuilder` export (the default export is deprecated and logs a runtime warning):

```ts
import {createImageUrlBuilder, type SanityImageSource} from '@sanity/image-url'
import {getSanityConfig} from './api'

export function urlFor(source: SanityImageSource) {
  const {projectId, dataset} = getSanityConfig()
  return createImageUrlBuilder({
    projectId: projectId || 'placeholder',
    dataset,
  }).image(source)
}
```

### `src/sanity/lib/queries.ts` — typed GROQ queries

Always wrap queries in `defineQuery` for Sanity TypeGen. Project the image field (`mainImage`) directly rather than dereferencing `mainImage.asset->url` — `@sanity/image-url` builds CDN URLs straight from `asset._ref` without extra reference joins or unnecessary image-asset sync tags:

```ts
import {defineQuery} from 'groq'

export const POSTS_QUERY = defineQuery(`*[_type == "post" && defined(slug.current)] | order(publishedAt desc)[0...12]{
  _id,
  title,
  "slug": slug.current,
  publishedAt,
  mainImage
}`)

export const POST_QUERY = defineQuery(`*[_type == "post" && slug.current == $slug][0]{
  _id,
  title,
  "slug": slug.current,
  publishedAt,
  mainImage,
  body
}`)
```

## 4. Data Fetching with `createServerFn` & Route Loaders

Wrap `sanityFetch` in `createServerFn` so route loaders fetch on the server during both SSR and client-side navigation. Import server functions **statically** (never via dynamic `import()`), so TanStack Start's Vite plugin replaces server implementations with RPC stubs in browser bundles. When a server function needs multiple queries, run them in parallel with `Promise.all` instead of awaiting them sequentially.

### `src/sanity/lib/serverFns.ts`

```ts
import {createServerFn} from '@tanstack/react-start'
import {sanityFetch} from './fetch.server'
import {POST_QUERY, POSTS_QUERY} from './queries'

// Sanity TypeGen emits `media?: unknown` on image fields, which trips TanStack Start's
// strict output serializability type check even though GROQ responses are plain JSON.
// `strict: {output: false}` keeps input validation strict while preserving full TypeGen types.
export const getPosts = createServerFn({method: 'GET', strict: {output: false}})
  .validator((data?: {lastLiveEventId?: string}) => data ?? {})
  .handler(async ({data}) =>
    sanityFetch({query: POSTS_QUERY, lastLiveEventId: data.lastLiveEventId}),
  )

export const getPostBySlug = createServerFn({method: 'GET', strict: {output: false}})
  .validator((data: {slug: string; lastLiveEventId?: string}) => data)
  .handler(async ({data}) =>
    sanityFetch({
      query: POST_QUERY,
      params: {slug: data.slug},
      lastLiveEventId: data.lastLiveEventId,
    }),
  )
```

> **Version note:** Check the project's installed `@tanstack/react-start` version in `package.json`:
> - **`>= 1.169.0` (stable):** `.inputValidator()` was removed; use `.validator(...)`.
> - **`< 1.169.0` (older RC pins, including some hosted templates such as Lovable):** use `.inputValidator(...)` and omit `strict` if not supported by that version.

### Route loaders (`src/routes/index.tsx` and `src/routes/posts.$slug.tsx`)

```tsx
// src/routes/index.tsx
import {createFileRoute, Link} from '@tanstack/react-router'
import {getLiveEventId} from '@/sanity/lib/liveCursor'
import {getPosts} from '@/sanity/lib/serverFns'

export const Route = createFileRoute('/')({
  loader: () => getPosts({data: {lastLiveEventId: getLiveEventId()}}),
  component: HomePage,
})

function HomePage() {
  const {data: posts} = Route.useLoaderData()

  return (
    <ul>
      {(posts ?? []).map((post) => (
        <li key={post._id}>
          <Link to="/posts/$slug" params={{slug: post.slug}}>
            {post.title}
          </Link>
        </li>
      ))}
    </ul>
  )
}
```

```tsx
// src/routes/posts.$slug.tsx
import {PortableText} from '@portabletext/react'
import {createFileRoute, notFound} from '@tanstack/react-router'
import {urlFor} from '@/sanity/lib/image'
import {getLiveEventId} from '@/sanity/lib/liveCursor'
import {getPostBySlug} from '@/sanity/lib/serverFns'

export const Route = createFileRoute('/posts/$slug')({
  loader: async ({params}) => {
    const result = await getPostBySlug({
      data: {slug: params.slug, lastLiveEventId: getLiveEventId()},
    })
    if (!result.data) throw notFound()
    return result
  },
  component: PostPage,
})

function PostPage() {
  const {data: post} = Route.useLoaderData()

  return (
    <article>
      <h1>{post.title}</h1>
      {post.mainImage?.asset && (
        <img
          src={urlFor(post.mainImage).width(1200).auto('format').url()}
          alt={post.mainImage.alt || post.title || ''}
        />
      )}
      {post.body && <PortableText value={post.body} />}
    </article>
  )
}
```

### Browser-only `lastLiveEventId` cursor (`src/sanity/lib/liveCursor.ts`)

Guard module-level live cursor state with `typeof window !== 'undefined'` so a browser live-event ID can never leak across SSR requests:

```ts
let latestLiveEventId: string | undefined

export function setLiveEventId(id?: string) {
  if (typeof window === 'undefined') return
  latestLiveEventId = id
}

export function getLiveEventId(): string | undefined {
  return typeof window === 'undefined' ? undefined : latestLiveEventId
}
```

## 5. CORS & Real-Time Updates (Live Content API)

- **Server-side reads (`createServerFn`) bypass browser CORS**, so SSR and server-function navigations work as soon as `VITE_SANITY_PROJECT_ID` and `VITE_SANITY_DATASET` are configured.
- **Browser-side requests and Live Content API subscriptions (`client.live.events({includeDrafts: false})`) require CORS origins** on the Sanity project:
  - Local dev: `http://localhost:3000`
  - Lovable / cloud preview & published hosts: `https://*.lovable.app` and `https://*.lovableproject.com`
- **Always set `allowCredentials: false` on shared platform wildcard origins** (such as `https://*.lovable.app` and `https://*.lovableproject.com`). Public published reads and `client.live.events({includeDrafts: false})` connect anonymously and never need credentials; enabling credentials on a multi-tenant wildcard lets any app hosted on that domain make authenticated Sanity requests as a signed-in user. *(Sanity MCP's `add_cors_origin` defaults to `allowCredentials: true`, so pass `allowCredentials: false` explicitly.)*

To live-refresh published content without a full page reload, subscribe to `client.live.events({includeDrafts: false})` once in `src/routes/__root.tsx`:

- Refresh only on `event.type === 'message'` (matching active `syncTags`) and `event.type === 'restart'`. **Do not** refresh on `reconnect` — transient disconnects and retry loops emit `reconnect` and can trigger unnecessary refetch storms.
- Always return `null` from `<SanityLive />` (avoid rendering an always-on screen-reader "connected" status span that stays stale when offline).

### Standard TanStack Router (`Route.useLoaderData`)

```tsx
// src/components/SanityLive.tsx
import {useRouter, useRouterState} from '@tanstack/react-router'
import {useEffect, useRef} from 'react'
import {getSanityConfig} from '@/sanity/lib/api'
import {client} from '@/sanity/lib/client'
import {setLiveEventId} from '@/sanity/lib/liveCursor'

export function SanityLive() {
  const router = useRouter()
  const matches = useRouterState({select: (s) => s.matches})
  const activeTagsRef = useRef<string[]>([])

  activeTagsRef.current = matches.flatMap((m) =>
    m.loaderData &&
    typeof m.loaderData === 'object' &&
    'tags' in m.loaderData &&
    Array.isArray(m.loaderData.tags)
      ? (m.loaderData.tags as string[])
      : [],
  )

  useEffect(() => {
    if (!getSanityConfig().isConfigured) return
    const sub = client.live.events({includeDrafts: false}).subscribe({
      next: (event) => {
        if (event.type === 'restart') {
          setLiveEventId(undefined)
          void router.invalidate()
        } else if (
          event.type === 'message' &&
          event.tags.some((tag) => activeTagsRef.current.includes(tag))
        ) {
          setLiveEventId(event.id)
          void router.invalidate()
        }
      },
    })
    return () => sub.unsubscribe()
  }, [router])

  return null
}
```

### Apps using `@tanstack/react-query` (e.g., Lovable's default TanStack Start template)

If route loaders use `context.queryClient.ensureQueryData(...)` and components read via `useSuspenseQuery(...)`, `router.invalidate()` alone will return cached React Query entries whenever `staleTime > 0`. Invalidate React Query **before** invalidating the router, and use non-colliding query keys such as `['sanity', 'posts', 'list']` vs `['sanity', 'posts', 'detail', slug]`:

```tsx
const refresh = (eventId?: string) => {
  setLiveEventId(eventId)
  void queryClient
    .invalidateQueries({queryKey: ['sanity']})
    .then(() => router.invalidate())
}

// Read active sync tags directly from the query cache:
const activeTags = queryClient
  .getQueriesData<{tags?: string[]}>({queryKey: ['sanity']})
  .flatMap(([, data]) => data?.tags ?? [])
```

## 6. Draft Mode & Visual Editing (Optional)

Only add Draft Mode and Visual Editing when the user wants draft previews or click-to-edit overlays inside Sanity Studio's Presentation Tool. This requires `SANITY_API_READ_TOKEN` (a viewer-role token kept strictly on the server — never pass it to browser code or `VITE_*` vars; see the `security` rule).

1. **Signed preview cookie (edge-compatible):** Sign an `HttpOnly` cookie with Web Crypto (`crypto.subtle.sign` HMAC-SHA256) using `setCookie`/`getCookie`/`deleteCookie` from `@tanstack/react-start/server` so it works identically on Node.js and Cloudflare Workers. Over HTTPS, set `sameSite: 'none'` and `secure: true` so Presentation Tool's cross-site iframe (`*.sanity.studio`) sends the cookie.
2. **Preview enable endpoint (`src/routes/api/draft-mode/enable.ts`):** Validate the preview URL with `validatePreviewUrl` from `@sanity/preview-url-secret` in a TanStack Start server route, and guard against open redirects (allow only relative paths starting with `/` and not `//`):

```ts
import {validatePreviewUrl} from '@sanity/preview-url-secret'
import {createFileRoute} from '@tanstack/react-router'
import {getSanityConfig} from '@/sanity/lib/api'
import {client} from '@/sanity/lib/client'
import {enableDraftModeCookie} from '@/sanity/lib/draftMode.server'

function safeRedirectPath(pathname: string | undefined): string {
  return pathname && pathname.startsWith('/') && !pathname.startsWith('//') ? pathname : '/'
}

export const Route = createFileRoute('/api/draft-mode/enable')({
  server: {
    handlers: {
      GET: async ({request}) => {
        const {projectId, dataset, apiVersion} = getSanityConfig()
        const token = typeof process !== 'undefined' ? process.env.SANITY_API_READ_TOKEN : undefined
        if (!token) return new Response('SANITY_API_READ_TOKEN is required', {status: 500})

        const {isValid, redirectTo = '/'} = await validatePreviewUrl(
          client.withConfig({projectId, dataset, apiVersion, token, useCdn: false}),
          request.url,
        )
        if (!isValid) return new Response('Invalid preview secret', {status: 401})

        await enableDraftModeCookie(request.url, token)
        return new Response(null, {
          status: 307,
          headers: {Location: safeRedirectPath(redirectTo)},
        })
      },
    },
  },
})
```

3. **Client-only `<VisualEditing />` component:** Lazy-load `@sanity/visual-editing/enable-visual-editing` inside `useEffect` (render only when Draft Mode is active) and wire `history` and `refresh` to TanStack Router (`router.navigate` and `router.invalidate()`).
4. **Stega cleaning:** Strip invisible stega characters before using CMS strings in conditionals, routing, or CSS lookups:

```ts
import {stegaClean} from '@sanity/client/stega'

const isDark = stegaClean(theme) === 'dark'
```

## 7. Common Pitfalls & Smoke Test

- **Module-scope `process.env`:** Evaluates to `undefined` on Cloudflare Workers and Lovable. Read `process.env` only inside `.handler()` or server route handlers.
- **Bracket notation on `import.meta.env`:** Use `import.meta.env.VITE_SANITY_*` (dot notation), never `import.meta.env['VITE_SANITY_*']`, so Vite statically replaces individual keys.
- **Importing `*.server.ts` from a route or component:** Pulls server code into the browser bundle and throws `ReferenceError: process is not defined` on client navigation even when SSR passes. Always cross the boundary through `createServerFn`.
- **Wildcard CORS origins with credentials enabled:** Always pass `allowCredentials: false` for shared builder domains (`https://*.lovable.app`, `https://*.lovableproject.com`).
- **Requiring a read token on public datasets:** Blocks setup unnecessarily. Public datasets work read-only with zero token.
- **Gitignoring `.env` in Lovable:** Breaks preview and published builds because `VITE_*` variables are build-time values.
- **Refetching on `reconnect` or skipping React Query invalidation:** Subscribe to `message` (matching sync tags) and `restart` only; if using `@tanstack/react-query`, call `queryClient.invalidateQueries(...)` before `router.invalidate()`.
- **`.validator()` vs `.inputValidator()` mismatch:** `@tanstack/react-start >= 1.169.0` uses `.validator()`; older `< 1.169.0` pins use `.inputValidator()`.
- **Smoke test both render paths:** Load `/` directly (SSR), then click an in-app `<Link>` to a detail route (client navigation) and check the browser console for zero errors.
