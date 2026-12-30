import type { GameFormat, Player } from '../data/types'
import { formatPosShort, getPositionRangeForFormat } from '../engine/positions'
import { getCreditsUsed, TEAM_CREDIT_BUDGET } from '../engine/draftEngine'

export interface ExportPlayingXIOptions {
  teamName: string
  managerName?: string
  format: GameFormat
  stadiumName?: string
  squad: Player[]
  intent?: string
  bowlPlan?: string
}

/** Escape text for PDF literal strings and ensure clean ASCII for Helvetica. */
function pdfSafe(input: string): string {
  return input
    .replace(/[–—]/g, '-')
    .replace(/[·•]/g, '|')
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
}

/**
 * Generates a real, downloadable PDF 1.4 file (A4 Portrait, zero blue palette:
 * ivory card accents, deep charcoal text, pink-crimson header bar) using
 * pure TypeScript — zero external dependencies, instant download on desktop & mobile!
 */
export function downloadPlayingXIPdf(opts: ExportPlayingXIOptions): void {
  const { teamName, managerName, format, stadiumName, squad, intent, bowlPlan } = opts
  const W = 595.28 // A4 width pt
  const H = 841.89 // A4 height pt

  const cmds: string[] = []
  const rect = (x: number, y: number, w: number, h: number, r: number, g: number, b: number) => {
    cmds.push(`${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`)
  }
  const strokeLine = (x1: number, y1: number, x2: number, y2: number, r: number, g: number, b: number, lw = 0.7) => {
    cmds.push(`${lw.toFixed(2)} w ${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} RG ${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`)
  }
  const text = (x: number, y: number, size: number, str: string, font: 'F1' | 'F2' = 'F1', r = 0.118, g = 0.098, b = 0.086) => {
    cmds.push(`BT /${font} ${size} Tf ${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg ${x.toFixed(2)} ${y.toFixed(2)} Td (${pdfSafe(str)}) Tj ET`)
  }

  // Page subtle ivory background (#FAF6EE)
  rect(0, 0, W, H, 0.98, 0.965, 0.933)

  // Top Pink-Crimson Header Banner (#C82560)
  rect(0, H - 102, W, 102, 0.784, 0.145, 0.376)
  // Dark Charcoal Bottom Stripe (#1E1916)
  rect(0, H - 108, W, 6, 0.118, 0.098, 0.086)

  text(36, H - 40, 10, 'CHASE IT | OFFICIAL PLAYING XI SHEET', 'F2', 1, 1, 1)
  text(36, H - 70, 24, teamName.toUpperCase().slice(0, 30), 'F2', 1, 1, 1)
  const subParts = [`FORMAT: ${format}`]
  if (managerName) subParts.push(`CAPTAIN/MGR: ${managerName}`)
  if (stadiumName) subParts.push(`VENUE: ${stadiumName}`)
  text(36, H - 90, 9.5, subParts.join('  |  '), 'F1', 0.98, 0.92, 0.94)

  // Meta summary card
  const creditsUsed = getCreditsUsed(squad)
  const osCount = squad.filter((p) => p.isOverseas).length
  const metaY = H - 150
  rect(36, metaY, W - 72, 30, 1, 1, 1)
  strokeLine(36, metaY, W - 36, metaY, 0.85, 0.8, 0.74, 0.8)
  strokeLine(36, metaY + 30, W - 36, metaY + 30, 0.85, 0.8, 0.74, 0.8)
  const tacticsText = intent || bowlPlan ? `  |  Intent: ${intent ?? 'BALANCED'}  |  Bowl: ${bowlPlan ?? 'BALANCED'}` : ''
  text(
    48,
    metaY + 11,
    9.5,
    `Squad: ${squad.length} players   |   Overseas: ${osCount}   |   Credits: ${creditsUsed.toFixed(1)} / ${TEAM_CREDIT_BUDGET}${tacticsText}`,
    'F2',
    0.118,
    0.098,
    0.086,
  )

  // Table header bar
  let y = H - 184
  rect(36, y, W - 72, 24, 0.118, 0.098, 0.086)
  text(44, y + 8, 8.5, 'NO', 'F2', 1, 1, 1)
  text(76, y + 8, 8.5, 'PLAYER', 'F2', 1, 1, 1)
  text(230, y + 8, 8.5, 'COUNTRY', 'F2', 1, 1, 1)
  text(310, y + 8, 8.5, 'ROLE', 'F2', 1, 1, 1)
  text(358, y + 8, 8.5, 'BEST', 'F2', 1, 1, 1)
  text(412, y + 8, 8.5, `${format} RECORD`, 'F2', 1, 1, 1)
  text(522, y + 8, 8.5, 'CR', 'F2', 1, 1, 1)

  y -= 26
  const rowH = 30
  const maxRows = Math.min(15, squad.length)

  for (let i = 0; i < maxRows; i++) {
    const p = squad[i]
    const isBench = i >= 11
    const rec = p.records[format]
    const pos = getPositionRangeForFormat(p, format)

    // Alternating subtle row fill
    if (i % 2 === 0) {
      rect(36, y, W - 72, rowH, 1, 1, 1)
    } else {
      rect(36, y, W - 72, rowH, 0.96, 0.94, 0.9)
    }
    if (i === 11) {
      // Divider between Playing XI and Impact/Substitutes
      strokeLine(36, y + rowH + 1, W - 36, y + rowH + 1, 0.784, 0.145, 0.376, 1.4)
    } else {
      strokeLine(36, y, W - 36, y, 0.88, 0.84, 0.79, 0.5)
    }

    const slotLabel = isBench ? (format === 'IPL' && i === 11 ? 'IMP' : 'SUB') : `#${i + 1}`
    text(44, y + 11, 9, slotLabel, 'F2', isBench ? 0.784 : 0.118, isBench ? 0.145 : 0.098, isBench ? 0.376 : 0.086)
    text(76, y + 14, 9.5, p.name.slice(0, 26), 'F2', 0.118, 0.098, 0.086)
    text(76, y + 4, 7.2, `${p.hand} | ${p.bowlingType === 'NONE' ? 'Non-bowler' : p.bowlingType}`, 'F1', 0.42, 0.37, 0.33)
    text(230, y + 11, 8.5, p.country.slice(0, 13), 'F1', 0.25, 0.22, 0.2)
    text(310, y + 11, 8.5, p.role, 'F2', 0.784, 0.145, 0.376)
    text(358, y + 11, 8.5, formatPosShort(pos.range), 'F1', 0.25, 0.22, 0.2)
    const statLine =
      p.role === 'BOWL'
        ? `${rec.matches}m | ${rec.wickets}w | Ec ${rec.econ || '-'}`
        : `${rec.matches}m | ${rec.runs}r | Avg ${rec.matches ? rec.avg : '-'}`
    text(412, y + 11, 8.0, statLine, 'F1', 0.118, 0.098, 0.086)
    text(522, y + 11, 8.5, p.credits.toFixed(1), 'F2', 0.118, 0.098, 0.086)

    y -= rowH
    if (y < 60) break
  }

  // Footer
  strokeLine(36, 48, W - 36, 48, 0.784, 0.145, 0.376, 1.0)
  text(36, 30, 8.5, `Generated on ${new Date().toLocaleDateString('en-IN')} | Chase It`, 'F1', 0.42, 0.37, 0.33)
  text(W - 148, 30, 8.5, 'build by "vihS"[::-1]', 'F2', 0.784, 0.145, 0.376)

  const streamContent = cmds.join('\n')
  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /MediaBox [0 0 ${W.toFixed(2)} ${H.toFixed(2)}] /Contents 6 0 R >>\nendobj\n`,
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
    `6 0 obj\n<< /Length ${streamContent.length} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
  ]

  let pdf = '%PDF-1.4\n'
  const offsets: number[] = [0]
  for (const obj of objects) {
    offsets.push(pdf.length)
    pdf += obj
  }
  const xrefPos = pdf.length
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`

  const bytes = new Uint8Array(pdf.length)
  for (let i = 0; i < pdf.length; i++) {
    bytes[i] = pdf.charCodeAt(i) & 0xff
  }
  const blob = new Blob([bytes], { type: 'application/pdf' })
  const url = URL.createObjectURL(blob)
  const safeName = teamName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'playing-xi'
  const a = document.createElement('a')
  a.href = url
  a.download = `${safeName}-${format.toLowerCase()}-playing-xi.pdf`
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1500)
}
