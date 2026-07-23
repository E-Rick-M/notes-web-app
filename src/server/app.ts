import { serveStatic } from 'hono/bun'
import { Hono } from 'hono'
import { secureHeaders } from 'hono/secure-headers'
import { auth } from './auth'

export const app = new Hono()

app.use('*', secureHeaders())

app.get('/api/health', (context) =>
  context.json({
    status: 'ok',
  }),
)

app.on(['POST', 'GET'], '/api/auth/*', (context) => auth.handler(context.req.raw))

app.all('/api/*', (context) => context.json({ error: 'Not found' }, 404))

app.use('*', serveStatic({ root: './dist' }))
app.get('*', serveStatic({ path: './dist/index.html' }))
