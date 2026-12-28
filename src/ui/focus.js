// Where the arrow keys take the focus. Pure: rects in ({ left, right, top, bottom }), an index out.
// Every press moves to another button, and going on in one direction comes round again:
//   left / right   the next button in the same row; past its end, the next row in reading order, and from the last
//                  button back to the first
//   up / down      the nearest row in that direction, at the button most in line; past the edge, the other side

const mid = r => ({ x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 });
const gap = (a0, a1, b0, b1) => Math.max(0, a0 - b1, b0 - a1);   // between two intervals, 0 when they overlap
// Side by side: the middle of one lies within the height of the other.
const sameRow = (a, b) => (mid(a).y > b.top && mid(a).y < b.bottom) || (mid(b).y > a.top && mid(b).y < a.bottom);

// Indexes row by row, each from left to right.
export function readingOrder(rects) {
  const rows = [];
  for (const i of rects.map((_, i) => i).sort((a, b) => mid(rects[a]).y - mid(rects[b]).y)) {
    const row = rows.find(r => sameRow(rects[r[0]], rects[i]));
    if (row) row.push(i); else rows.push([i]);
  }
  return rows.flatMap(row => row.sort((a, b) => rects[a].left - rects[b].left));
}

const least = (list, score) => list.reduce((best, i) => (best === -1 || score(i) < score(best) ? i : best), -1);

export function nextFocus(rects, cur, dx, dy) {
  const c = rects[cur], others = rects.map((_, i) => i).filter(i => i !== cur);
  if (!others.length) return cur;
  if (dx) {
    const beside = others.filter(i => sameRow(rects[i], c) && (mid(rects[i]).x - mid(c).x) * dx > 0);
    if (beside.length) return least(beside, i => Math.abs(mid(rects[i]).x - mid(c).x));
    const order = readingOrder(rects), at = order.indexOf(cur);
    return order[(at + dx + order.length) % order.length];
  }
  const aside = i => gap(rects[i].left, rects[i].right, c.left, c.right) * 2 + Math.abs(mid(rects[i]).x - mid(c).x) * 0.1 + rects[i].left * 0.01;   // a tie goes to the left one
  const rows = others.filter(i => !sameRow(rects[i], c)), ahead = rows.filter(i => (mid(rects[i]).y - mid(c).y) * dy > 0);
  if (ahead.length) return least(ahead, i => gap(rects[i].top, rects[i].bottom, c.top, c.bottom) + aside(i));
  if (!rows.length) return cur;
  const edge = Math.min(...rows.map(i => mid(rects[i]).y * dy));   // the row furthest back
  return least(rows.filter(i => mid(rects[i]).y * dy < edge + (c.bottom - c.top) / 2), aside);
}
