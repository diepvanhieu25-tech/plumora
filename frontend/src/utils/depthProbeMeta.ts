import { apiGetConceptPlaybook } from '../api'
import type { ConceptPlaybookDetailResponse } from '../types'
import { getLearnerCached, setLearnerCached } from './learnerQueryCache'

export function resolveDepthProbePlaybookMeta(
  domainSlug: string,
  conceptSlug: string,
  onMeta: (title: string, hasCodeChallenge: boolean) => void,
  isMounted: () => boolean,
): void {
  const playbookCacheKey = `learner:playbook:${domainSlug}:${conceptSlug}`
  const cachedPb = getLearnerCached<ConceptPlaybookDetailResponse>(playbookCacheKey)
  if (cachedPb?.node?.title) {
    onMeta(cachedPb.node.title, Boolean(cachedPb.node.has_code_challenge ?? true))
    return
  }
  void apiGetConceptPlaybook(domainSlug, conceptSlug)
    .then((pbRes) => {
      setLearnerCached(playbookCacheKey, pbRes)
      if (!isMounted() || !pbRes?.node?.title) return
      onMeta(pbRes.node.title, Boolean(pbRes.node.has_code_challenge ?? true))
    })
    .catch(() => null)
}
