export function gridCapacity(height: number, columns: number, gap: number, minHeight: number) {
  const rows = Math.max(1, Math.floor((height + gap) / (minHeight + gap)))
  return {
    size: rows * columns,
    rowHeight: Math.max(minHeight, Math.min(244, Math.floor((height - (rows - 1) * gap) / rows))),
  }
}

export function marketPage(total: number, size: number, anchor: number) {
  const pages = Math.max(1, Math.ceil(total / size))
  const current = Math.min(pages, Math.floor(anchor / size) + 1)
  const start = (current - 1) * size
  const end = Math.min(total, start + size)
  const numbers: number[] = []
  for (let i = 1; i <= pages; i++) {
    if (
      pages <= 7 ||
      i === 1 ||
      i === pages ||
      Math.abs(i - current) <= 1 ||
      (current < 4 && i <= 5) ||
      (current > pages - 3 && i > pages - 5)
    )
      numbers.push(i)
  }
  return { pages, current, start, end, numbers }
}
