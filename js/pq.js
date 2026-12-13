/**
 * A small binary min-heap used as the priority queue for Dijkstra, A* and
 * Greedy Best-First Search.
 *
 * Items are ordered by (primary, secondary, insertion order), so ties are
 * broken deterministically: first by the secondary key (A* uses the
 * heuristic here, which makes it head straight for the goal on open
 * ground), then first-in-first-out.
 */
export class MinHeap {
  constructor() {
    this.items = [];
    this.counter = 0;
  }

  get size() {
    return this.items.length;
  }

  push(value, primary, secondary = 0) {
    const item = { value, primary, secondary, order: this.counter++ };
    const a = this.items;
    a.push(item);
    let i = a.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (!less(a[i], a[parent])) break;
      [a[i], a[parent]] = [a[parent], a[i]];
      i = parent;
    }
  }

  pop() {
    const a = this.items;
    if (a.length === 0) return undefined;
    const top = a[0];
    const last = a.pop();
    if (a.length > 0) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && less(a[l], a[m])) m = l;
        if (r < a.length && less(a[r], a[m])) m = r;
        if (m === i) break;
        [a[i], a[m]] = [a[m], a[i]];
        i = m;
      }
    }
    return top;
  }
}

function less(x, y) {
  if (x.primary !== y.primary) return x.primary < y.primary;
  if (x.secondary !== y.secondary) return x.secondary < y.secondary;
  return x.order < y.order;
}
