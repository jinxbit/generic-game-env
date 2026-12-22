/**
 * How many ids go into one `.in(…)` filter. They travel in the URL, 37
 * characters each, and web servers refuse one that is too long (often past
 * 8 KB); PostgREST also stops an answer at 1000 rows without a word, which 8
 * players in each of 100 rooms stay under.
 */
export const ID_BATCH_SIZE = 100

/**
 * All rows of a query filtered by a list of ids that can grow without bound
 * (every room of the site, every game an account ever played), read in batches
 * side by side and joined in the order of the ids' batches. Throws the first
 * error.
 */
export async function selectByIds<Row>(ids: string[], query: (batch: string[]) => PromiseLike<{ data: unknown; error: unknown }>): Promise<Row[]> {
  const batches: string[][] = []
  for (let start = 0; start < ids.length; start += ID_BATCH_SIZE) batches.push(ids.slice(start, start + ID_BATCH_SIZE))
  const answers = await Promise.all(batches.map((batch) => query(batch)))
  return answers.flatMap(({ data, error }) => {
    if (error) throw error
    return (data ?? []) as Row[]
  })
}
