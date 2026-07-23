import { app } from './app'

const configuredPort = Number.parseInt(Bun.env.PORT ?? '', 10)

export default {
  port: Number.isFinite(configuredPort) ? configuredPort : 3000,
  fetch: app.fetch,
}
