// Stands in for node:zlib in a round's worker, which zips the text itself at the end.
export const gzipSync = (text: string) => ({ toString: () => text })
