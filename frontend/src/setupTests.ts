import '@testing-library/jest-dom/vitest'
import { afterEach } from 'vitest'
import { clearLearnerCache } from './utils/learnerQueryCache'

afterEach(() => {
  clearLearnerCache()
})
