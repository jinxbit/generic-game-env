import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { WikiMarkdown, markdownBlocks } from '../WikiMarkdown.tsx'

describe('wiki Markdown', () => {
  it('splits paragraphs, headings, lists, quotations and rules', () => {
    const blocks = markdownBlocks('**Crete** is an island.\nIt is large.\n\n### Rulers\n- Minos\n- Idomeneus\n1. First\n2. Second\n> A saying.\n\n---\nEnd.')
    expect(blocks.map((b) => b.kind)).toEqual(['p', 'h', 'ul', 'ol', 'quote', 'hr', 'p'])
    expect(blocks[2]).toEqual({ kind: 'ul', items: ['Minos', 'Idomeneus'] })
  })

  it('shows bold, italics and live entity links', () => {
    const opened: string[] = []
    const { container } = render(<WikiMarkdown text={'**Crete** is ruled by [the *Minoans*](empire:minoans), a_b_c stays.'} onOpen={(id) => opened.push(id)} linkClass={() => 'x'} serif="serif" />)
    expect(container.querySelector('b')?.textContent).toBe('Crete')
    expect(container.querySelector('button i')?.textContent).toBe('Minoans')
    expect(container.textContent).toContain('a_b_c stays.')
    fireEvent.click(screen.getByRole('button'))
    expect(opened).toEqual(['empire:minoans'])
  })
})
