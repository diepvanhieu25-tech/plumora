import { useEffect, useMemo, useRef, useState } from 'react'
import { apiExpertGetDomainGraph, apiGetDomains } from '../api'
import { useOptionalBackOfficeStudio } from './useBackOfficeStudio'
import type { ExpertGraphNodeItem } from '../types/expert'
import type { DomainListItem } from '../types/learnerV2'

export function useExpertDomainConcepts(
  defaultConceptSlug = 'net-internet',
  skipGraphFetch = false,
) {
  const studio = useOptionalBackOfficeStudio()
  const [localDomains, setLocalDomains] = useState<DomainListItem[]>([])
  const [localDomain, setLocalDomain] = useState('backend')
  const [localConcept, setLocalConcept] = useState(defaultConceptSlug)
  const [concepts, setConcepts] = useState<ExpertGraphNodeItem[]>([])
  const [conceptQuery, setConceptQuery] = useState('')

  const domains = studio ? studio.domains : localDomains
  const selectedDomain = studio ? studio.selectedDomainSlug : localDomain
  const setSelectedDomain = studio ? studio.setSelectedDomainSlug : setLocalDomain
  const conceptSlug = studio ? studio.selectedConceptSlug : localConcept
  const setConceptSlug = studio ? studio.setSelectedConceptSlug : setLocalConcept
  const conceptSlugRef = useRef(conceptSlug)
  conceptSlugRef.current = conceptSlug

  useEffect(() => {
    if (studio) return
    void (async () => {
      try {
        const res = await apiGetDomains()
        setLocalDomains(res.domains)
        if (res.domains.length > 0) setLocalDomain(res.domains[0].slug)
      } catch {
        // handled cleanly
      }
    })()
  }, [studio])

  useEffect(() => {
    if (!selectedDomain || skipGraphFetch) return
    void (async () => {
      try {
        const graph = await apiExpertGetDomainGraph(selectedDomain)
        setConcepts(graph.nodes)
        if (graph.nodes.length > 0 && !graph.nodes.some((n) => n.slug === conceptSlugRef.current)) {
          setConceptSlug(graph.nodes[0].slug)
        }
      } catch {
        setConcepts([])
      }
    })()
  }, [selectedDomain, setConceptSlug, skipGraphFetch])

  const matchingConcepts = useMemo(() => {
    const q = conceptQuery.trim().toLowerCase()
    const base = q
      ? concepts.filter((c) => c.title.toLowerCase().includes(q) || c.slug.toLowerCase().includes(q))
      : concepts
    if (base.length === 0 || base.some((c) => c.slug === conceptSlug)) return base
    const cur = concepts.find((c) => c.slug === conceptSlug)
    return cur ? [cur, ...base] : base
  }, [concepts, conceptQuery, conceptSlug])

  return {
    studio,
    domains,
    selectedDomain,
    setSelectedDomain,
    conceptSlug,
    setConceptSlug,
    concepts,
    conceptQuery,
    setConceptQuery,
    matchingConcepts,
  }
}
