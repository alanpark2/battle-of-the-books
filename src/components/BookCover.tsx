export function BookCover({
  title,
  imageUrl,
  className = 'h-14 w-10',
}: {
  title: string
  imageUrl?: string | null
  className?: string
}) {
  if (!imageUrl) return null
  return <img src={imageUrl} alt={title} className={`${className} shrink-0 rounded-md object-cover`} />
}

export function coverForTitle(books: Array<{ title: string; imageUrl?: string | null }>, title: string | null | undefined) {
  if (!title) return null
  return books.find((book) => book.title === title)?.imageUrl ?? null
}
