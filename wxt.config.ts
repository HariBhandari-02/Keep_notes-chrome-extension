import { defineConfig } from 'wxt'

export default defineConfig({
  srcDir: 'src',
  publicDir: 'public',
  modules: ['@wxt-dev/module-react'],
  manifest: {
    name: 'Keep Notes',
    short_name: 'Keep Notes',
    description: 'A fast, local-first floating notepad. Capture notes while you read without leaving the page.',
    permissions: ['storage', 'activeTab', 'scripting', 'declarativeContent'],
    content_security_policy: {
      extension_pages: "script-src 'self'; object-src 'self'; base-uri 'none'; form-action 'none'",
    },
    action: {
      default_title: 'Open Keep Notes',
      default_icon: {
        16: 'icons/icon16.png',
        32: 'icons/icon32.png',
        48: 'icons/icon48.png',
        128: 'icons/icon128.png',
      },
    },
    icons: {
      16: 'icons/icon16.png',
      32: 'icons/icon32.png',
      48: 'icons/icon48.png',
      128: 'icons/icon128.png',
    },
    commands: {
      'toggle-panel': {
        suggested_key: { default: 'Alt+Shift+K', mac: 'Alt+Shift+K' },
        description: 'Toggle the Keep Notes floating panel',
      },
    },
  },
})
