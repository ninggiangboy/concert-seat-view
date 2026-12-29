// Static site only: there is no Worker code, `pnpm run deploy` uploads the build.
export default {
  worker: {
    name: 'concert-seat-view',
    compatibilityDate: '2026-12-29',
    domains: ['concert-seat-view.ninggiangboy.com'],
  },
}
