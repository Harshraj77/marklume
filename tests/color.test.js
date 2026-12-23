import { describe, expect, it } from 'vitest'
import { hexToRgb } from '../src/color.js'

describe('hexToRgb', () => {
  it('reads both long and minified short forms', () => {
    expect(hexToRgb(' #0066cc ')).toEqual([0, 102, 204])
    expect(hexToRgb('#06c')).toEqual([0, 102, 204])
  })
})
