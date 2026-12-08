import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { ChevronDown, X } from 'lucide-react'

export interface CityOption {
  name: string
  code: string
  first_char?: string
}

const cityCollator = new Intl.Collator('zh-CN-u-co-pinyin')

export function CityMultiSelect({ options, value, onChange, message }: {
  options: CityOption[]
  value: string[]
  onChange: (cities: string[]) => void
  message: string
}) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const dropdownId = useId()
  const groups = useMemo(() => {
    const byInitial = new Map<string, CityOption[]>()
    const ordered = [...options].sort((a, b) => cityCollator.compare(a.name, b.name))
    for (const city of ordered) {
      const initial = (city.first_char || '').trim().toUpperCase()
      const key = /^[A-Z]$/.test(initial) ? initial : '#'
      const group = byInitial.get(key) ?? []
      group.push(city)
      byInitial.set(key, group)
    }
    return [...byInitial.entries()].sort(([a], [b]) => a.localeCompare(b, 'en'))
  }, [options])
  const needle = query.trim()
  const visibleGroups = needle
    ? groups.map(([initial, cities]) => ({ initial, cities: cities.filter(city => city.name.includes(needle)) }))
      .filter(group => group.cities.length > 0)
    : groups.map(([initial, cities]) => ({ initial, cities }))

  const close = () => {
    setOpen(false)
    setQuery('')
  }

  useEffect(() => {
    if (!open) return
    const handlePointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) close()
    }
    document.addEventListener('pointerdown', handlePointerDown)
    return () => document.removeEventListener('pointerdown', handlePointerDown)
  }, [open])

  const toggle = (name: string) => onChange(value.includes(name) ? value.filter(item => item !== name) : [...value, name])
  return (
    <div
      ref={root}
      className="relative w-full max-w-xl"
      onBlur={event => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) close()
      }}
      onKeyDown={event => {
        if (event.key === 'Escape' && open) {
          event.preventDefault()
          event.stopPropagation()
          input.current?.focus()
          close()
        }
      }}
    >
      <div
        className="relative flex min-h-10 flex-wrap items-center gap-1.5 rounded-lg border border-card-border bg-card p-1.5 pr-8 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/30"
        onClick={event => {
          if (event.target instanceof Element && event.target.closest('button')) return
          input.current?.focus()
          setOpen(true)
        }}
      >
        {value.map(name => (
          <button key={name} type="button" onClick={() => toggle(name)} aria-label={`移除${name}`} className="flex items-center gap-1 rounded-md bg-secondary px-2 py-1 text-xs font-medium text-primary hover:bg-primary/15">
            {name}
            <X aria-hidden="true" className="h-3 w-3 shrink-0" />
          </button>
        ))}
        <input
          ref={input}
          type="search"
          aria-label="搜索城市"
          aria-controls={open ? dropdownId : undefined}
          value={query}
          placeholder="搜索城市名称"
          onFocus={() => setOpen(true)}
          onChange={event => {
            setQuery(event.target.value)
            setOpen(true)
          }}
          className="min-w-24 flex-1 bg-transparent px-1.5 py-1 text-sm text-foreground outline-none placeholder:text-muted"
        />
        <ChevronDown aria-hidden="true" className={`pointer-events-none absolute right-2.5 top-3 h-4 w-4 text-muted ${open ? 'rotate-180' : ''}`} />
      </div>
      {open && (
        <div id={dropdownId} className="absolute z-20 mt-1 max-h-72 w-full overflow-y-auto overscroll-contain rounded-lg border border-card-border bg-card shadow-lg">
          {visibleGroups.map(({ initial, cities }) => (
            <section key={initial} aria-label={initial}>
              <h4 className="sticky top-0 z-10 border-b border-card-border bg-surface-muted px-3 py-1.5 text-sm font-bold text-foreground">{initial}</h4>
              <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 p-2 sm:grid-cols-3">
                {cities.map(city => (
                  <label key={city.code} className="flex min-w-0 cursor-pointer items-start gap-2 rounded-md px-2 py-1.5 text-sm text-foreground hover:bg-secondary">
                    <input type="checkbox" checked={value.includes(city.name)} onChange={() => toggle(city.name)} className="mt-0.5 h-4 w-4 shrink-0 accent-primary" />
                    {city.name}
                  </label>
                ))}
              </div>
            </section>
          ))}
          {!visibleGroups.length && <p className="p-2 text-xs text-muted">{message || '没有匹配的城市。'}</p>}
        </div>
      )}
    </div>
  )
}
