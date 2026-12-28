/** A map that keeps the `limit` entries used last and drops the rest. */
export class Lru<K, V> {
  private readonly map = new Map<K, V>()
  constructor(private readonly limit: number) {}
  get size(): number {
    return this.map.size
  }
  get(key: K): V | undefined {
    const value = this.map.get(key)
    if (value === undefined) return undefined
    this.map.delete(key)
    this.map.set(key, value)
    return value
  }
  set(key: K, value: V): V {
    this.map.delete(key)
    this.map.set(key, value)
    if (this.map.size > this.limit) this.map.delete(this.map.keys().next().value as K)
    return value
  }
  take(key: K, make: () => V): V {
    return this.get(key) ?? this.set(key, make())
  }
}
