// One game at a time, in a process of its own: a game that hangs or crashes takes nothing else with it.
import { playGame, type Job } from './play.ts'

process.on('message', (job: Job) => {
  try {
    process.send!({ game: playGame(job) })
  } catch (error) {
    process.send!({ error: error instanceof Error ? (error.stack ?? error.message) : String(error), n: job.n })
  }
})
