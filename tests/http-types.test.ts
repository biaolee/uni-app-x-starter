import { expectTypeOf, it } from 'vitest'
import { http } from '../http/request'

it('types all HTTP methods with one data-only result', () => {
  if (false) {
    expectTypeOf(http.get<number>('/items'))
      .toEqualTypeOf<Promise<number>>()
    expectTypeOf(http.post<number>('/items'))
      .toEqualTypeOf<Promise<number>>()
    expectTypeOf(http.put<number>('/items'))
      .toEqualTypeOf<Promise<number>>()
    expectTypeOf(http.delete<number>('/items'))
      .toEqualTypeOf<Promise<number>>()
  }
})
