Deno.test(
  'publishes the owned poster as featured media and stops after an ambiguous upload',
  async () => {
    const supabaseOrigin = 'https://supabase.example.org'
    const wordpressOrigin = 'https://wordpress.example.org'
    const userId = '00000000-0000-4000-8000-000000000101'
    const env = {
      SUPABASE_URL: supabaseOrigin,
      SUPABASE_ANON_KEY: 'anon-key',
      SUPABASE_SERVICE_ROLE_KEY: 'service-key',
    }
    const previousEnv = Object.keys(env).map((name) => [name, Deno.env.get(name)] as const)
    for (const [name, value] of Object.entries(env)) Deno.env.set(name, value)

    const bytes = new Uint8Array(40)
    const header = new DataView(bytes.buffer)
    const fields = [0x89504e47, 0x0d0a1a0a, 13, 0x49484452, 1080, 1350]
    fields.forEach((value, index) => header.setUint32(index * 4, value))
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
    const asset = Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('') + '.png'
    const calls: string[] = []
    let uploadStatus = 201
    let postStatus = 201
    const fetchBefore = globalThis.fetch
    globalThis.fetch = async (input, init) => {
      const request = new Request(input, init)
      const url = new URL(request.url)
      if (url.origin === supabaseOrigin) {
        if (url.pathname.endsWith('/connected_accounts'))
          return Response.json({ site_url: wordpressOrigin })
        if (url.pathname.endsWith('/provider_credentials'))
          return Response.json({
            credentials: { username: 'editor', application_password: 'test-password' },
          })
        if (url.pathname.endsWith('/wordpress_site_approvals'))
          return Response.json([{ hostname: 'wordpress.example.org', status: 'approved' }])
        if (url.pathname.endsWith('/poster-assets/' + userId + '/' + asset))
          return new Response(bytes, { headers: { 'Content-Type': 'image/png' } })
      }
      if (url.origin === wordpressOrigin) {
        calls.push(request.method + ' ' + url.pathname)
        if (url.pathname.endsWith('/media/42') && request.method === 'DELETE')
          return Response.json({ deleted: true })
        if (url.pathname.endsWith('/media')) {
          if (
            request.headers.get('Content-Type') !== 'image/png' ||
            (await request.arrayBuffer()).byteLength !== bytes.length
          )
            return new Response(null, { status: 400 })
          return Response.json({ id: 42 }, { status: uploadStatus })
        }
        if (url.pathname.endsWith('/posts')) {
          const post = await request.json()
          if (
            post.featured_media !== 42 ||
            post.title !== 'Article title' ||
            !post.content.includes('Article body')
          )
            return new Response(null, { status: 400 })
          return Response.json({ id: 123 }, { status: postStatus })
        }
      }
      throw new Error('Unexpected mocked endpoint: ' + url.pathname)
    }

    try {
      const { publishWordPress } = await import('../functions/_shared/wordpress.ts')
      const content = {
        version: {
          destination: 'WordPress',
          posterAsset: asset,
          title: 'Article title',
          body: 'Article body',
        },
      }
      const published = await publishWordPress('test-account', userId, content, 'test-key')
      if (
        published.status !== 'published' ||
        published.postId !== '123' ||
        calls.join(',') !== 'POST /wp-json/wp/v2/media,POST /wp-json/wp/v2/posts'
      )
        throw new Error('The WordPress post did not use the uploaded media.')

      calls.length = 0
      postStatus = 403
      const rejected = await publishWordPress('test-account', userId, content, 'test-key')
      if (rejected.status !== 'failed' || calls.at(-1) !== 'DELETE /wp-json/wp/v2/media/42')
        throw new Error('A rejected post did not clean up its media.')

      calls.length = 0
      uploadStatus = 503
      const uncertain = await publishWordPress('test-account', userId, content, 'test-key')
      if (uncertain.status !== 'uncertain' || calls.join(',') !== 'POST /wp-json/wp/v2/media')
        throw new Error('An ambiguous upload should stop before creating a post.')
    } finally {
      globalThis.fetch = fetchBefore
      for (const [name, previous] of previousEnv) {
        if (previous === undefined) Deno.env.delete(name)
        else Deno.env.set(name, previous)
      }
    }
  },
)
