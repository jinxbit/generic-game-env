import { fork } from "node:child_process";
import { appendFileSync, existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
// packages/chronicle-lab/src/training/pairs.ts
const { positionals: [command, id], values: o } = parseArgs({
	allowPositionals: true,
	options: Object.fromEntries([
		"from",
		"to",
		"at-once",
		"machine",
		"until"
	].map((k) => [k, { type: "string" }]))
});
if (command !== "play" || !id) throw new Error("play <round>");
const dir = join(process.env.AI_TRAINING_DIR, id);
const round = JSON.parse(readFileSync(join(dir, "round.json"), "utf8"));
const file = join(dir, `games-${o.machine ?? "here"}.jsonl`);
const until = o.until ? Date.parse(o.until) : 1e400;
if (Number.isNaN(until)) throw new Error("--until takes a time.");
const have = /* @__PURE__ */ new Set();
for (const f of readdirSync(dir)) if (/^games-.*\.jsonl$/.test(f)) for (const line of readFileSync(join(dir, f), "utf8").split("\n")) try {
	have.add(JSON.parse(line).n);
} catch {}
if (existsSync(file) && !readFileSync(file, "utf8").endsWith("\n")) appendFileSync(file, "\n");
const todo = [];
for (let n = Number(o.from ?? 0); n < Math.min(Number(o.to ?? 1e400), round.deals * 2); n++) if (!have.has(n)) todo.push(n);
console.log(`${id}: ${have.size} games played, ${todo.length} to go.`);
async function line() {
	let child;
	for (let n = todo.shift(); n !== void 0 && Date.now() < until; n = todo.shift()) {
		const odd = n % 2, seed = round.first + Math.floor(n / 2);
		const isNew = Array.from({ length: round.players }, (_, i) => (i + odd) % 2);
		child ??= fork(join(import.meta.dirname, "worker.mjs"), { execArgv: ["--max-old-space-size=1500"] });
		const c = child;
		const answer = await new Promise((done) => {
			const onExit = (code) => done({
				error: `The game's process ended (${code}).`,
				gone: true
			});
			c.once("exit", onExit);
			c.once("message", (m) => {
				c.off("exit", onExit);
				done(m);
			});
			c.send({
				n,
				seed,
				turns: round.turns,
				cut: round.cut,
				options: round.options,
				seats: isNew.map((k) => k ? round.a : round.b)
			});
		});
		if (answer.error) {
			console.log(`${id} #${n} failed: ${answer.error}`);
			if (answer.gone) child = void 0;
			continue;
		}
		const g = answer.game;
		appendFileSync(file, JSON.stringify({
			round: id,
			n,
			seed,
			odd,
			new: isNew,
			code: round.code,
			glory: g.glory,
			curve: g.curve,
			empires: g.empires,
			turns: g.turns,
			moves: g.moves,
			battles: g.battles,
			finished: g.finished,
			seconds: g.seconds,
			thinking: g.thinking,
			refused: g.refused ?? [],
			at: g.at,
			rulesVersion: g.rulesVersion,
			log: g.log
		}) + "\n");
		console.log(`${id} #${n}: seed ${seed} odd ${odd}: ${g.glory.join(" ")} in ${g.seconds}s`);
	}
	child?.kill();
}
await Promise.all(Array.from({ length: Number(o["at-once"] ?? 4) }, line));
export {};
