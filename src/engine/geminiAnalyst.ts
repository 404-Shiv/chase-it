import type { AnalystReport, GameConfig, MatchSimulationResult, TeamSetup } from '../data/types'

const STORAGE_KEY = 'chase-it-gemini-api-key'

export function getSavedGeminiKey(): string {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored && stored.trim()) return stored.trim()
  } catch {
    // ignore storage errors
  }
  const envKey = import.meta.env.VITE_GEMINI_API_KEY
  return typeof envKey === 'string' ? envKey.trim() : ''
}

export function saveGeminiKey(key: string): void {
  try {
    if (key.trim()) localStorage.setItem(STORAGE_KEY, key.trim())
    else localStorage.removeItem(STORAGE_KEY)
  } catch {
    // ignore storage errors
  }
}

export interface GeminiAssessment {
  grade: string
  verdict: string
  strengths: string[]
  fixes: string[]
  whatIfSummary: string
  whatIfTips: string[]
  raw?: string
}

/**
 * Calls Google Gemini API to grade the match AND narrate the What-If Lab
 * counterfactual Monte Carlo scenarios in natural cricket-analyst voice.
 */
export async function assessGradeWithGemini(
  apiKey: string,
  userTeam: TeamSetup,
  match: MatchSimulationResult,
  config: GameConfig,
  report: AnalystReport,
): Promise<GeminiAssessment> {
  const xiSummary = userTeam.xi
    .slice(0, 11)
    .map((p, i) => `#${i + 1} ${p.name} (${p.role}, ${p.country}, best #${p.bestPosition.flexRange[0]}-${p.bestPosition.flexRange[1]})`)
    .join('; ')

  const whatIfData = report.whatIfs
    .map((w) => `- ${w.title}: ${w.baselineWinPct}% -> ${w.tweakedWinPct}% (${w.deltaPct >= 0 ? '+' : ''}${w.deltaPct}%)`)
    .join('\n')

  const prompt = [
    'You are an expert cricket strategy analyst for the game Chase It.',
    `Format: ${config.format} | Difficulty: ${config.difficulty} | Score Basis: ${config.scoreBasis}`,
    `Stadium: ${config.condition.pitchName} (${config.condition.weatherName})`,
    `Team: ${userTeam.meta.name} | Intent: ${userTeam.intent} | Bowl Plan: ${userTeam.bowlPlan}`,
    `Playing XI & Order: ${xiSummary}`,
    `Result: ${match.marginText} (PoM: ${match.playerOfMatch})`,
    `Position Fit: ${report.positionFitScore}/100 | Condition Fit: ${report.conditionFitScore}/100`,
    'Monte Carlo What-If Lab Results:',
    whatIfData,
    'Respond ONLY with strict JSON (no markdown fences) matching:',
    '{"grade":"A+|A|B+|B|C|D","verdict":"2 sharp sentences on why the match went this way","strengths":["point 1","point 2"],"fixes":["fix 1","fix 2"],"whatIfSummary":"2-3 punchy sentences explaining the What-If Lab numbers and the single smartest change","whatIfTips":["short actionable tip 1","short actionable tip 2"]}',
  ].join('\n')

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey.trim())}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.45, maxOutputTokens: 480 },
      }),
    },
  )

  if (!res.ok) {
    const errText = await res.text()
    throw new Error(`Gemini API error (${res.status}): ${errText.slice(0, 180)}`)
  }

  const data = await res.json()
  const text: string = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? ''
  const cleaned = text.replace(/```json|```/g, '').trim()

  try {
    const parsed = JSON.parse(cleaned)
    return {
      grade: String(parsed.grade ?? report.grade),
      verdict: String(parsed.verdict ?? report.headline),
      strengths: Array.isArray(parsed.strengths) ? parsed.strengths.map(String) : report.strengths,
      fixes: Array.isArray(parsed.fixes) ? parsed.fixes.map(String) : report.leaks,
      whatIfSummary: String(parsed.whatIfSummary ?? 'Review the delta cards above to see which tactical tweak adds the most win probability.'),
      whatIfTips: Array.isArray(parsed.whatIfTips) ? parsed.whatIfTips.map(String) : [],
    }
  } catch {
    return {
      grade: report.grade,
      verdict: text.slice(0, 260) || report.headline,
      strengths: report.strengths,
      fixes: report.leaks,
      whatIfSummary: text.slice(0, 320) || 'Gemini returned a freeform response.',
      whatIfTips: [],
      raw: text,
    }
  }
}
