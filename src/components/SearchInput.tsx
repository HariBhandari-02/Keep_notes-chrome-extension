import { Search, X } from 'lucide-react'
import type { KeyboardEvent } from 'react'

interface SearchInputProps {
  value: string
  onChange: (value: string) => void
}

export function SearchInput({ value, onChange }: Readonly<SearchInputProps>) {
  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Escape') return
    event.stopPropagation()
    event.preventDefault()
    if (value) {
      onChange('')
    } else {
      event.currentTarget.blur()
    }
  }

  return (
    <div className="flex items-center gap-2 rounded-lg bg-ink-100 px-2.5 ring-1 ring-transparent transition-shadow focus-within:bg-white focus-within:ring-brand-500/60 dark:bg-ink-800/70 dark:focus-within:bg-ink-800">
      <Search size={14} className="shrink-0 text-ink-400" aria-hidden="true" />
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="Search notes…"
        aria-label="Search notes"
        autoFocus
        spellCheck={false}
        className="h-8 w-full min-w-0 bg-transparent text-[12.5px] text-ink-800 outline-none placeholder:text-ink-400 dark:text-ink-100 dark:placeholder:text-ink-500 [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Clear search"
          title="Clear search"
          className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-ink-400 outline-none transition-colors hover:bg-ink-200 hover:text-ink-700 focus-visible:ring-2 focus-visible:ring-brand-500/70 dark:hover:bg-ink-700 dark:hover:text-ink-200"
        >
          <X size={12} strokeWidth={2.4} aria-hidden="true" />
        </button>
      )}
    </div>
  )
}
