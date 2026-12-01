import { mountWhenReady } from '../content/mountPanel'

// Registered at runtime (not in the manifest): the background worker injects this
// script on demand with chrome.scripting.executeScript, so no host permissions are needed.
export default defineContentScript({
  registration: 'runtime',
  matches: [],
  cssInjectionMode: 'manual',
  main() {
    mountWhenReady()
  },
})
