// Coalesce physical sources for one logical control without quantizing time
// to a render frame. A pointer cancellation releases only that pointer.
export class InputEdges {
  private sources = new Map<string, Set<string>>();
  change(key: string, source: string, down: boolean, stamp: number) {
    const set = this.sources.get(key) ?? new Set<string>();
    const previous = set.size > 0;
    if (down) set.add(source);
    else set.delete(source);
    if (set.size) this.sources.set(key, set);
    else this.sources.delete(key);
    if (previous !== set.size > 0) return { key, down, stamp };
  }
  clear() {
    this.sources.clear();
  }
}
