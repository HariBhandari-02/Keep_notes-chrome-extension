import { registerBackground } from '../background/panelInjection'

export default defineBackground({
  type: 'module',
  main() {
    registerBackground()
  },
})
