export type LearnVisualAssetKey =
  | 'plumi-guiding'
  | 'plumi-thinking'
  | 'plumi-celebrating'
  | 'learn-discovery-hero'
  | 'learn-mastery-badge'
  | 'domain-backend'
  | 'domain-frontend'
  | 'domain-devops'
  | 'domain-data'
  | 'domain-qa'
  | 'domain-se-core'

const BUNDLED_ASSETS = import.meta.glob<string>('../assets/learn/*.{webp,png,jpg,jpeg}', {
  eager: true,
  import: 'default',
})

const ASSET_BY_BASENAME: Record<string, string> = {}
for (const [path, url] of Object.entries(BUNDLED_ASSETS)) {
  const filename = path.split('/').pop() ?? ''
  const stem = filename.replace(/\.(webp|png|jpg|jpeg)$/i, '')
  if (stem && url) {
    ASSET_BY_BASENAME[stem] = url
  }
}

/**
 * Resolves optional Google Flow generated visuals placed in `src/assets/learn/`.
 * Returns `null` when an image has not been dropped in yet, avoiding 404 requests.
 */
export function getLearnVisualAsset(key: LearnVisualAssetKey): string | null {
  return ASSET_BY_BASENAME[key] ?? null
}
