// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ThemeToggle } from '../src/components/ThemeToggle'

describe('theme', () => {
  it('switches from light to dark when clicked', () => {
    const onChange = vi.fn()
    render(<ThemeToggle theme="light" onChange={onChange} />)

    fireEvent.click(screen.getByRole('button', { name: /Theme: Light/ }))
    expect(onChange).toHaveBeenCalledWith('dark')
  })

  it('switches from dark to light when clicked', () => {
    const onChange = vi.fn()
    render(<ThemeToggle theme="dark" onChange={onChange} />)

    fireEvent.click(screen.getByRole('button', { name: /Theme: Dark/ }))
    expect(onChange).toHaveBeenCalledWith('light')
  })
})
