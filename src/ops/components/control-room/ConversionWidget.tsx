"use client"

/**
 * ConversionWidget — interactive volumetric conversion form.
 * SR-011: V@15C and V@60F from lib/volumetrics/conversions.ts.
 * Resets when selectedNodeId changes. Local state only (no store persistence).
 * UI copy: Spanish.
 *
 * NOTE: DOMAIN_RULES.md §1.3 defines a single fixed thermal expansion coefficient
 * α = 0.0007 /°C for the project — no API-dependent alpha formula or table exists.
 * Therefore, °API gravity has no effect on VCF and the input is not present.
 * Label reflects the simplification honestly.
 */

import { useState } from "react"
import { toVolume15C, toVolume60F } from "@/ops/lib/volumetrics/conversions"

// ============================================================================
// TYPES
// ============================================================================

interface ConversionResult {
	volume15C: number
	volume60F: number
}

// ============================================================================
// PROPS
// ============================================================================

export interface ConversionWidgetProps {
	/** When this value changes, the form resets. SR-011 req 3. */
	selectedNodeId: string | null
}

// ============================================================================
// COMPONENT
// ============================================================================

/**
 * ConversionWidget renders an interactive form for volumetric corrections.
 * Inputs: observed volume (m³), observed temperature (°C), API gravity (°API).
 * On submit, displays V@15C and V@60F.
 * Resets on selectedNodeId change — local state only.
 * SR-011.
 */
export function ConversionWidget({ selectedNodeId }: ConversionWidgetProps) {
	// Local form state — SR-011 req 5 (no store persistence)
	const [volumeM3, setVolumeM3] = useState("")
	const [tempC, setTempC] = useState("")
	const [result, setResult] = useState<ConversionResult | null>(null)
	const [error, setError] = useState<string | null>(null)

	// Inputs reset when the selected node changes because the parent remounts
	// this widget with `key={selectedNodeId}` — SR-011 req 3–4.

	function handleCalculate(e: React.FormEvent) {
		e.preventDefault()
		setError(null)

		const v = parseFloat(volumeM3)
		const t = parseFloat(tempC)

		if (isNaN(v) || isNaN(t)) {
			setError("Ingrese valores numéricos válidos en todos los campos.")
			return
		}

		if (v <= 0) {
			setError("El volumen debe ser mayor que cero.")
			return
		}

		// conversions.ts expects temperature in °F — convert from °C
		const tF = (t * 9) / 5 + 32

		try {
			setResult({
				volume15C: toVolume15C(v, tF),
				volume60F: toVolume60F(v, tF),
			})
		} catch {
			setError("Error en el cálculo. Verifique los valores ingresados.")
		}
	}

	function handleReset() {
		setVolumeM3("")
		setTempC("")
		setResult(null)
		setError(null)
	}

	const labelClass = "text-[12px] font-medium uppercase tracking-wide text-muted-foreground"
	const inputClass =
		"min-h-11 w-full rounded-md border bg-background px-2.5 py-1.5 text-[13px] text-foreground tabular-nums focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 sm:min-h-9"
	const monoStyle = { fontFamily: "var(--font-geist-mono), monospace" }

	return (
		<section className="flex flex-col gap-3 p-4" aria-label="Conversión volumétrica">
			{/* Panel header */}
			<header>
				{/* The panel frame already shows this title. */}
				<h2 className="sr-only">Conversión volumétrica</h2>
				<p className="text-muted-foreground text-[12px]" style={monoStyle}>
					Corrección lineal — α fijo 0.0007/°C
				</p>
				{selectedNodeId ? (
					<p className="text-muted-foreground mt-0.5 text-[12px]" style={monoStyle}>
						Nodo: {selectedNodeId}
					</p>
				) : (
					<p className="text-muted-foreground mt-0.5 text-[12px]" style={monoStyle}>
						Seleccione un nodo en el diagrama
					</p>
				)}
			</header>

			{/* Form — SR-011 req 1–2 */}
			<form onSubmit={handleCalculate} className="flex flex-col gap-2.5" noValidate>
				{/* Volumen observado */}
				<div className="flex flex-col gap-1">
					<label htmlFor="conv-volume" className={labelClass} style={monoStyle}>
						Volumen observado (m³)
					</label>
					<input
						id="conv-volume"
						type="number"
						min="0"
						step="any"
						value={volumeM3}
						onChange={(e) => setVolumeM3(e.target.value)}
						className={inputClass}
						style={monoStyle}
						placeholder="0.00"
						aria-label="Volumen observado en metros cúbicos"
					/>
				</div>

				{/* Temperatura */}
				<div className="flex flex-col gap-1">
					<label htmlFor="conv-temp" className={labelClass} style={monoStyle}>
						Temperatura (°C)
					</label>
					<input
						id="conv-temp"
						type="number"
						step="any"
						value={tempC}
						onChange={(e) => setTempC(e.target.value)}
						className={inputClass}
						style={monoStyle}
						placeholder="15.0"
						aria-label="Temperatura en grados Celsius"
					/>
				</div>

				{/* Error message */}
				{error && (
					<p className="text-ops-critical text-[12px]" style={monoStyle}>
						{error}
					</p>
				)}

				{/* Action buttons */}
				<div className="flex gap-2 pt-1">
					<button
						type="submit"
						className="bg-muted text-foreground/75 hover:bg-muted/60 hover:text-foreground min-h-11 flex-1 rounded-md border px-3 py-1.5 text-[12px] font-medium tracking-wide uppercase transition-colors"
						style={monoStyle}
					>
						Calcular
					</button>
					<button
						type="button"
						onClick={handleReset}
						className="text-muted-foreground hover:border-foreground/25 hover:text-foreground min-h-11 rounded-md border px-3 py-1.5 text-[12px] font-medium tracking-wide uppercase transition-colors"
						style={monoStyle}
					>
						Restablecer
					</button>
				</div>
			</form>

			{/* Results — SR-011 req 2 */}
			{result && (
				<div className="border-border flex flex-col gap-2 border-t pt-3">
					<p className={`${labelClass} mb-0.5`} style={monoStyle}>
						Resultado
					</p>
					<div className="flex flex-col gap-1.5">
						<div className="flex items-baseline justify-between">
							<span
								className="text-muted-foreground text-[12px] tracking-wide uppercase"
								style={monoStyle}
							>
								V@15°C
							</span>
							<span className="text-foreground text-sm tabular-nums" style={monoStyle}>
								{result.volume15C.toFixed(2)} m³
							</span>
						</div>
						<div className="flex items-baseline justify-between">
							<span
								className="text-muted-foreground text-[12px] tracking-wide uppercase"
								style={monoStyle}
							>
								V@60°F
							</span>
							<span className="text-foreground text-sm tabular-nums" style={monoStyle}>
								{result.volume60F.toFixed(2)} m³
							</span>
						</div>
					</div>
				</div>
			)}
		</section>
	)
}
