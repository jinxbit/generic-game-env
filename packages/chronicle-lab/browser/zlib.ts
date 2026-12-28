// Stands in for node:zlib in the browser: a speed test doesn't keep its games' moves.
export const gzipSync = () => ({ toString: () => '' })
