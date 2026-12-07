/**
 * Seed generator for the operations modules.
 * Runs generateWorld with a fixed seed, validates the result and writes
 * src/ops/lib/data/seed.json. The JSON is committed; the app never generates
 * data at module load.
 *
 * Usage: pnpm generate:ops-seed
 */

import { mkdirSync, writeFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

import { DEFAULT_CONFIG } from "../src/ops/lib/data/config"
import { generateWorld } from "../src/ops/lib/data/generate"
import { validateWorld } from "../src/ops/lib/data/validate"

/** Fixed seed so the committed seed.json is always reproducible. */
const FIXED_SEED = 2026

const OUTPUT_PATH = resolve(
	dirname(fileURLToPath(import.meta.url)),
	"../src/ops/lib/data/seed.json"
)

function main(): void {
	console.log(`Generating operations world with seed=${FIXED_SEED}...`)
	const world = generateWorld({ ...DEFAULT_CONFIG, seed: FIXED_SEED })

	const validation = validateWorld(world)
	if (!validation.valid) {
		console.error("Validation FAILED. Errors:")
		for (const err of validation.errors) console.error(`  - ${err}`)
		process.exit(1)
	}

	const json = JSON.stringify(world, null, 2)
	mkdirSync(dirname(OUTPUT_PATH), { recursive: true })
	writeFileSync(OUTPUT_PATH, json, "utf-8")

	console.log("Validation PASSED. Entity counts:")
	console.log(`  stations: ${world.stations.length}`)
	console.log(`  tanks: ${world.tanks.length}`)
	console.log(`  equipment: ${world.equipment.length}`)
	console.log(`  shippers: ${world.shippers.length}`)
	console.log(`  movements: ${world.movements.length}`)
	console.log(`  workOrders: ${world.workOrders.length}`)
	console.log(`  cathodicReadings: ${world.cathodicReadings.length}`)
	console.log(`Written to ${OUTPUT_PATH} (${(Buffer.byteLength(json) / 1024).toFixed(1)} KB)`)
}

main()
