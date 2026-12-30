import type { BowlingType, FormatRecord, Player, PlayerRole, TraitRatings } from './types'

type MiniSpec = [
  id: string,
  name: string,
  shortName: string,
  country: string,
  role: PlayerRole,
  hand: 'RHB' | 'LHB',
  bowl: BowlingType,
  eraSpan: string,
  activeCF: boolean,
  /** [batVsPace, batVsSpin, power, patience, pace, swing, spin, fitness, clutch] */
  traits: [number, number, number, number, number, number, number, number, number],
  /** [m, runs, avg, sr, wkts, econ] across T20/ODI/TEST/IPL scale */
  t20: [number, number, number, number, number, number],
  odi: [number, number, number, number, number, number],
  test: [number, number, number, number, number, number],
  ipl: [number, number, number, number, number, number],
  idealPos: number,
  range: [number, number],
  posLabel: string,
  milestone: string,
]

function mkRec(arr: [number, number, number, number, number, number]): FormatRecord {
  const [matches, runs, avg, sr, wickets, econ] = arr
  return {
    matches,
    runs,
    avg,
    sr,
    highScore: runs > 0 ? String(Math.round(avg * 2.3)) : '—',
    fifties: Math.round(runs / 420),
    hundreds: Math.round(runs / 1800),
    fours: Math.round(runs * 0.085),
    sixes: Math.round(runs * 0.032),
    wickets,
    bowlAvg: wickets > 0 ? Math.round(((matches * econ * 3.1) / wickets) * 10) / 10 : null,
    econ,
    bestBowl: wickets > 0 ? `${Math.min(6, Math.max(2, Math.round(wickets / 30) + 2))}/${Math.max(12, Math.round(econ * 3.2))}` : '—',
    fourW: Math.round(wickets / 32),
    fiveW: Math.round(wickets / 65),
  }
}

function mkTraits(t: [number, number, number, number, number, number, number, number, number]): TraitRatings {
  const [batVsPace, batVsSpin, powerHitting, patience, paceBowling, swingBowling, spinBowling, fitness, clutch] = t
  return { batVsPace, batVsSpin, powerHitting, patience, paceBowling, swingBowling, spinBowling, fitness, clutch }
}

const MINI: MiniSpec[] = [
  // === SOUTH AFRICA (+5 -> 11) ===
  ['faf', 'Faf du Plessis', 'F. du Plessis', 'South Africa', 'BAT', 'RHB', 'NONE', '2011–present', true, [89, 85, 84, 86, 14, 12, 16, 94, 91], [50, 1528, 35.5, 134.4, 0, 0], [143, 5507, 47.5, 88.6, 2, 6.2], [69, 4163, 40.0, 46.8, 0, 0], [154, 4773, 35.9, 136.4, 0, 0], 1, [1, 3], 'Opener (#1–3)', '4,773 IPL runs & 2-time CSK champion'],
  ['qdk', 'Quinton de Kock', 'Q. de Kock', 'South Africa', 'WK', 'LHB', 'NONE', '2012–present', true, [88, 84, 89, 78, 12, 10, 12, 90, 86], [92, 2584, 31.5, 138.3, 0, 0], [155, 6770, 45.7, 96.6, 0, 0], [54, 3300, 38.8, 70.9, 0, 0], [115, 3309, 31.2, 134.2, 0, 0], 1, [1, 2], 'Opener WK (#1–2)', '21 ODI centuries & 2-time MI IPL winner'],
  ['dmil', 'David Miller', 'D. Miller', 'South Africa', 'BAT', 'LHB', 'NONE', '2010–present', true, [84, 85, 93, 72, 12, 10, 12, 90, 93], [130, 2591, 33.2, 140.8, 0, 0], [176, 4576, 42.8, 103.5, 0, 0], [0, 0, 0, 0, 0, 0], [141, 3077, 36.2, 139.2, 0, 0], 5, [4, 6], 'Killer Miller (#4–6)', '3,077 IPL runs & World Cup clutch finisher'],
  ['tstub', 'Tristan Stubbs', 'T. Stubbs', 'South Africa', 'BAT', 'RHB', 'NONE', '2022–present', true, [82, 86, 94, 74, 18, 14, 24, 92, 86], [34, 642, 30.6, 146.2, 4, 7.6], [8, 256, 36.6, 98.4, 0, 0], [9, 496, 35.4, 52.8, 0, 0], [32, 745, 41.4, 173.3, 3, 9.5], 5, [4, 6], 'Power Finisher (#4–6)', '173.3 IPL strike rate breakout'],
  ['amark', 'Aiden Markram', 'A. Markram', 'South Africa', 'AR', 'RHB', 'SPIN', '2017–present', true, [84, 83, 84, 82, 14, 12, 68, 92, 88], [57, 1367, 29.7, 144.8, 13, 7.5], [75, 2248, 36.9, 94.2, 19, 5.2], [44, 2796, 35.4, 59.1, 4, 3.1], [52, 1180, 31.1, 134.8, 6, 8.2], 3, [2, 4], 'Middle Captain (#2–4)', 'Led SA to 2024 T20 WC Final & 2025 WTC title'],

  // === ENGLAND (+6 -> 11) ===
  ['emorg', 'Eoin Morgan', 'E. Morgan', 'England', 'BAT', 'LHB', 'NONE', '2006–2022', false, [84, 85, 90, 74, 12, 10, 12, 84, 94], [115, 2458, 28.6, 136.2, 0, 0], [248, 7701, 39.3, 91.2, 0, 0], [16, 700, 30.4, 49.4, 0, 0], [83, 1405, 22.7, 122.6, 0, 0], 5, [4, 6], 'Captain #5 (#4–6)', '2019 ODI World Cup winning captain'],
  ['jbair', 'Jonny Bairstow', 'J. Bairstow', 'England', 'WK', 'RHB', 'NONE', '2011–present', true, [89, 80, 91, 78, 12, 10, 12, 88, 86], [80, 1671, 29.8, 137.5, 0, 0], [107, 3868, 42.5, 103.0, 0, 0], [100, 6042, 36.4, 57.6, 0, 0], [50, 1589, 34.5, 144.5, 0, 0], 1, [1, 4], 'Explosive WK (#1–4)', '100 Tests & 144+ IPL strike rate'],
  ['scur', 'Sam Curran', 'S. Curran', 'England', 'AR', 'LHB', 'SWING', '2018–present', true, [74, 72, 80, 70, 80, 84, 14, 92, 90], [57, 336, 14.0, 123.5, 54, 8.2], [35, 560, 26.7, 94.6, 33, 6.2], [24, 815, 24.7, 54.0, 47, 3.3], [64, 997, 25.6, 136.8, 59, 9.6], 7, [6, 8], 'Swing AR (#6–8)', '2022 T20 World Cup Player of the Tournament'],
  ['lliv', 'Liam Livingstone', 'L. Livingstone', 'England', 'AR', 'RHB', 'SPIN', '2017–present', true, [78, 80, 94, 62, 14, 12, 72, 90, 84], [55, 886, 25.3, 149.2, 31, 7.9], [33, 812, 32.5, 105.0, 24, 5.7], [0, 0, 0, 0, 0, 0], [49, 1051, 26.3, 159.0, 13, 8.9], 5, [4, 7], 'Power AR (#4–7)', '159 IPL SR & dual-spin utility'],
  ['jarch', 'Jofra Archer', 'J. Archer', 'England', 'BOWL', 'RHB', 'FAST', '2016–present', true, [38, 34, 58, 36, 94, 88, 14, 82, 92], [29, 44, 8.8, 118.9, 36, 7.8], [30, 124, 12.4, 82.0, 49, 4.9], [13, 155, 7.8, 50.0, 42, 3.0], [40, 200, 14.3, 155.0, 48, 7.4], 9, [9, 10], 'Express Quick (#9–10)', '2019 WC Super Over & IPL 2020 MVP'],
  ['mali', 'Moeen Ali', 'M. Ali', 'England', 'AR', 'LHB', 'SPIN', '2014–present', true, [78, 82, 86, 76, 14, 12, 84, 88, 86], [92, 1229, 21.2, 142.4, 51, 8.4], [138, 2355, 24.3, 98.4, 111, 5.3], [68, 3094, 28.1, 51.3, 204, 3.6], [73, 1167, 22.4, 141.6, 41, 7.0], 3, [3, 7], 'Spin AR (#3–7)', '204 Test wickets & 2-time IPL champion (CSK)'],

  // === WEST INDIES (+6 -> 10) ===
  ['kpoll', 'Kieron Pollard', 'K. Pollard', 'West Indies', 'AR', 'RHB', 'FAST', '2007–2022', false, [82, 84, 96, 68, 74, 68, 14, 86, 96], [101, 1569, 25.3, 135.1, 42, 8.3], [123, 2706, 26.0, 94.5, 55, 5.5], [0, 0, 0, 0, 0, 0], [189, 3412, 28.7, 147.3, 69, 8.8], 6, [5, 7], 'MI Legend (#5–7)', '5-time IPL champion & 6 sixes in a T20I over'],
  ['dbravo', 'Dwayne Bravo', 'D. Bravo', 'West Indies', 'AR', 'RHB', 'SWING', '2006–2022', false, [76, 78, 84, 72, 84, 90, 14, 88, 96], [91, 1255, 22.0, 115.0, 78, 8.1], [164, 2968, 25.4, 82.3, 199, 5.4], [40, 2200, 31.4, 49.4, 86, 3.5], [161, 1560, 22.6, 129.6, 183, 8.4], 7, [6, 8], 'Death Champion (#6–8)', '2-time IPL Purple Cap & 2-time T20 WC winner'],
  ['shet', 'Shimron Hetmyer', 'S. Hetmyer', 'West Indies', 'BAT', 'LHB', 'NONE', '2016–present', true, [80, 84, 91, 66, 12, 10, 12, 88, 85], [64, 1018, 22.1, 134.8, 0, 0], [54, 1528, 33.2, 105.0, 0, 0], [16, 838, 27.9, 64.5, 0, 0], [79, 1484, 30.3, 153.2, 0, 0], 5, [4, 6], 'Left Finisher (#4–6)', '153+ IPL SR death-over left-hander'],
  ['rpow', 'Rovman Powell', 'R. Powell', 'West Indies', 'AR', 'RHB', 'FAST', '2016–present', true, [76, 78, 94, 60, 62, 56, 14, 90, 85], [89, 1749, 26.5, 142.8, 5, 8.9], [51, 979, 22.8, 88.2, 3, 6.2], [0, 0, 0, 0, 0, 0], [27, 360, 18.9, 147.5, 0, 0], 6, [5, 7], 'Power Hitter (#5–7)', 'West Indies T20I captain & huge six range'],
  ['jhold', 'Jason Holder', 'J. Holder', 'West Indies', 'AR', 'RHB', 'SWING', '2013–present', true, [72, 74, 78, 80, 82, 86, 14, 92, 85], [69, 491, 16.4, 122.4, 66, 8.5], [138, 2237, 24.9, 90.4, 159, 5.5], [69, 3073, 29.8, 52.8, 162, 2.8], [46, 259, 11.8, 121.0, 53, 8.6], 7, [7, 8], 'Tall AR (#7–8)', '200+ Test double century & 162 Test wickets'],
  ['ajose', 'Alzarri Joseph', 'A. Joseph', 'West Indies', 'BOWL', 'RHB', 'FAST', '2016–present', true, [32, 30, 44, 34, 88, 82, 14, 92, 84], [34, 120, 12.0, 108.0, 51, 8.6], [76, 390, 11.5, 74.0, 124, 5.3], [36, 512, 12.2, 54.0, 108, 3.3], [22, 27, 13.5, 96.4, 21, 9.6], 10, [9, 11], 'Hard-Length Quick (#9–11)', 'Best-ever IPL figures: 6/12 on debut!'],

  // === SRI LANKA (+6 -> 10) ===
  ['mjaya', 'Mahela Jayawardene', 'M. Jayawardene', 'Sri Lanka', 'BAT', 'RHB', 'NONE', '2006–2015', false, [92, 95, 78, 94, 14, 12, 18, 92, 94], [55, 1493, 31.8, 133.2, 0, 0], [448, 12650, 33.4, 79.0, 8, 5.5], [149, 11814, 49.8, 51.5, 6, 2.9], [80, 1802, 28.6, 123.3, 0, 0], 4, [2, 4], 'Silky Anchor (#2–4)', '11,814 Test runs & 103* in 2011 WC Final'],
  ['tdil', 'Tillakaratne Dilshan', 'T. Dilshan', 'Sri Lanka', 'AR', 'RHB', 'SPIN', '2006–2016', false, [88, 86, 86, 76, 14, 12, 68, 92, 88], [80, 1889, 28.2, 120.5, 9, 6.7], [330, 10290, 39.3, 86.2, 106, 4.8], [87, 5492, 40.9, 65.5, 39, 3.1], [52, 1153, 26.8, 114.5, 5, 8.2], 1, [1, 2], 'Dilscoop Opener (#1–2)', '10,290 ODI runs & inventor of the Dilscoop'],
  ['whas', 'Wanindu Hasaranga', 'W. Hasaranga', 'Sri Lanka', 'AR', 'RHB', 'SPIN', '2017–present', true, [68, 74, 84, 58, 14, 12, 93, 92, 89], [77, 712, 14.5, 129.0, 128, 7.0], [60, 964, 21.9, 104.2, 98, 5.1], [4, 196, 28.0, 62.0, 4, 3.6], [26, 72, 9.0, 105.9, 35, 8.1], 8, [7, 8], 'Wrist-Spin AR (#7–8)', '128 T20I wickets at 7.0 econ & 26 wkts IPL 2022'],
  ['amat', 'Angelo Mathews', 'A. Mathews', 'Sri Lanka', 'AR', 'RHB', 'SWING', '2008–present', true, [82, 80, 74, 88, 76, 82, 14, 86, 90], [90, 1416, 27.8, 120.5, 45, 7.1], [226, 5916, 40.2, 82.9, 126, 4.6], [116, 8026, 44.6, 49.4, 33, 3.2], [49, 724, 23.4, 125.9, 27, 8.2], 5, [4, 6], 'Veteran AR (#4–6)', '8,000+ Test runs & clutch ODI finisher'],
  ['kmen', 'Kusal Mendis', 'K. Mendis', 'Sri Lanka', 'WK', 'RHB', 'NONE', '2015–present', true, [82, 84, 84, 80, 12, 10, 12, 90, 82], [78, 1920, 25.9, 131.6, 0, 0], [140, 4312, 34.5, 88.2, 0, 0], [69, 4478, 36.4, 59.4, 0, 0], [0, 0, 0, 0, 0, 0], 3, [1, 4], 'Top-Order WK (#1–4)', 'Sri Lanka all-format scoring anchor'],
  ['casa', 'Charith Asalanka', 'C. Asalanka', 'Sri Lanka', 'BAT', 'LHB', 'SPIN', '2021–present', true, [80, 84, 86, 76, 14, 12, 54, 91, 86], [56, 1236, 24.7, 128.4, 6, 7.0], [72, 2448, 43.7, 91.5, 16, 5.2], [3, 88, 17.6, 48.0, 0, 0], [0, 0, 0, 0, 0, 0], 5, [4, 6], 'White-Ball Skipper (#4–6)', '43.7 ODI average & Sri Lanka captain'],

  // === AFGHANISTAN (+8 -> 10) ===
  ['mnabi', 'Mohammad Nabi', 'M. Nabi', 'Afghanistan', 'AR', 'RHB', 'SPIN', '2009–present', true, [76, 80, 85, 72, 14, 12, 85, 88, 90], [132, 2237, 22.4, 136.4, 97, 7.3], [170, 3632, 27.5, 86.8, 172, 4.3], [3, 33, 5.5, 38.0, 8, 3.1], [24, 215, 15.4, 146.3, 15, 7.2], 6, [5, 7], 'President AR (#5–7)', '172 ODI wickets at 4.3 econ & 2,200+ T20I runs'],
  ['mujeeb', 'Mujeeb Ur Rahman', 'M. Ur Rahman', 'Afghanistan', 'BOWL', 'RHB', 'SPIN', '2017–present', true, [24, 22, 28, 28, 14, 12, 88, 90, 84], [49, 44, 7.3, 88.0, 63, 6.4], [75, 180, 7.5, 74.0, 101, 4.3], [1, 18, 9.0, 62.0, 1, 3.4], [19, 12, 6.0, 85.7, 19, 8.2], 11, [10, 11], 'Powerplay Spinner (#10–11)', '6.36 T20I economy opening the bowling'],
  ['rgurb', 'Rahmanullah Gurbaz', 'R. Gurbaz', 'Afghanistan', 'WK', 'RHB', 'NONE', '2019–present', true, [86, 80, 91, 70, 12, 10, 12, 92, 86], [66, 1682, 25.5, 134.8, 0, 0], [49, 1796, 38.2, 95.8, 0, 0], [1, 51, 25.5, 58.0, 0, 0], [14, 289, 22.2, 133.8, 0, 0], 1, [1, 2], 'Blitz WK (#1–2)', '8 ODI centuries by age 23 & IPL 2024 winner'],
  ['izad', 'Ibrahim Zadran', 'I. Zadran', 'Afghanistan', 'BAT', 'RHB', 'NONE', '2019–present', true, [84, 82, 74, 86, 12, 10, 12, 92, 88], [44, 1105, 29.9, 110.2, 0, 0], [36, 1624, 50.8, 84.5, 0, 0], [7, 541, 38.6, 48.0, 0, 0], [0, 0, 0, 0, 0, 0], 1, [1, 2], 'Anchor Opener (#1–2)', '50.8 ODI average & 177 in Champions Trophy'],
  ['aomar', 'Azmatullah Omarzai', 'A. Omarzai', 'Afghanistan', 'AR', 'RHB', 'SWING', '2021–present', true, [76, 78, 84, 78, 80, 82, 14, 92, 86], [47, 474, 16.9, 124.2, 31, 8.2], [36, 984, 42.8, 95.2, 31, 5.6], [0, 0, 0, 0, 0, 0], [7, 42, 14.0, 127.3, 4, 8.8], 6, [5, 7], 'ICC ODI Cricketer (#5–7)', '2024 ICC ODI Cricketer of the Year'],
  ['ffar', 'Fazalhaq Farooqi', 'F. Farooqi', 'Afghanistan', 'BOWL', 'RHB', 'SWING', '2021–present', true, [18, 16, 20, 22, 86, 90, 14, 91, 86], [43, 12, 6.0, 62.0, 54, 6.8], [39, 36, 6.0, 58.0, 50, 5.4], [0, 0, 0, 0, 0, 0], [7, 2, 2.0, 50.0, 6, 9.2], 11, [10, 11], 'Left-Arm Swing (#10–11)', 'Joint-top wicket-taker 2024 T20 World Cup (17)'],
  ['naveen', 'Naveen-ul-Haq', 'Naveen-ul-Haq', 'Afghanistan', 'BOWL', 'RHB', 'FAST', '2019–present', true, [20, 18, 22, 24, 84, 82, 14, 90, 85], [48, 42, 8.4, 74.0, 67, 7.8], [15, 28, 7.0, 64.0, 22, 5.8], [0, 0, 0, 0, 0, 0], [18, 7, 3.5, 46.7, 25, 9.1], 11, [10, 11], 'Cutter Specialist (#10–11)', 'Smart slower-ball death bowler'],
  ['hshah', 'Hashmatullah Shahidi', 'H. Shahidi', 'Afghanistan', 'BAT', 'LHB', 'NONE', '2013–present', true, [76, 80, 62, 88, 12, 10, 14, 90, 84], [6, 48, 16.0, 92.3, 0, 0], [87, 2436, 33.8, 68.4, 0, 0], [10, 624, 41.6, 42.5, 0, 0], [0, 0, 0, 0, 0, 0], 4, [3, 4], 'ODI Captain (#3–4)', 'Afghanistan’s red-ball & ODI double-ton skipper'],

  // === NEW ZEALAND (+8 -> 10) ===
  ['rtay', 'Ross Taylor', 'R. Taylor', 'New Zealand', 'BAT', 'RHB', 'NONE', '2006–2022', false, [89, 86, 84, 88, 12, 10, 14, 90, 92], [102, 1909, 26.2, 122.4, 0, 0], [236, 8607, 47.6, 83.3, 0, 0], [112, 7683, 44.7, 59.5, 2, 2.2], [55, 1017, 25.4, 123.7, 0, 0], 4, [4, 5], 'NZ Great #4 (#4–5)', 'NZ’s first 100-cap player in all 3 formats'],
  ['bmcc', 'Brendon McCullum', 'B. McCullum', 'New Zealand', 'WK', 'RHB', 'NONE', '2006–2016', false, [92, 84, 96, 70, 12, 10, 12, 92, 92], [71, 2140, 35.7, 136.2, 0, 0], [260, 6083, 30.4, 96.4, 0, 0], [101, 6453, 38.6, 64.6, 1, 3.0], [109, 2880, 27.7, 131.7, 0, 0], 1, [1, 2], 'Baz Opener (#1–2)', '158* in the very first IPL match ever!'],
  ['dcon', 'Devon Conway', 'D. Conway', 'New Zealand', 'WK', 'LHB', 'NONE', '2020–present', true, [86, 86, 80, 86, 12, 10, 12, 91, 88], [50, 1408, 38.1, 127.8, 0, 0], [34, 1365, 45.5, 86.4, 0, 0], [27, 1796, 37.4, 49.5, 0, 0], [29, 982, 46.8, 141.3, 0, 0], 1, [1, 3], 'Class Left WK (#1–3)', 'IPL 2023 Final Player of the Match'],
  ['rrav', 'Rachin Ravindra', 'R. Ravindra', 'New Zealand', 'AR', 'LHB', 'SPIN', '2021–present', true, [88, 88, 85, 86, 14, 12, 74, 94, 90], [26, 342, 20.1, 128.4, 13, 7.2], [32, 1184, 42.3, 106.2, 18, 5.6], [15, 1054, 40.5, 58.2, 10, 3.4], [18, 412, 25.8, 148.0, 0, 0], 2, [1, 4], 'Young All-Rounder (#1–4)', '578 runs in 2023 World Cup + Test ton in India'],
  ['msan', 'Mitchell Santner', 'M. Santner', 'New Zealand', 'AR', 'LHB', 'SPIN', '2015–present', true, [70, 74, 72, 76, 14, 12, 88, 92, 88], [109, 725, 16.5, 122.4, 120, 7.0], [114, 1420, 27.3, 86.4, 118, 4.8], [30, 1018, 24.8, 44.0, 74, 2.7], [18, 70, 14.0, 109.4, 15, 7.0], 8, [7, 8], 'Spin Captain (#7–8)', '13/157 match-winning Test spell in Pune (2024)'],
  ['dmit', 'Daryl Mitchell', 'D. Mitchell', 'New Zealand', 'AR', 'RHB', 'FAST', '2019–present', true, [86, 89, 86, 84, 62, 58, 14, 92, 92], [70, 1426, 26.9, 136.4, 9, 8.8], [45, 1796, 51.3, 95.8, 14, 5.8], [31, 2002, 44.5, 52.8, 3, 3.4], [13, 318, 28.9, 142.6, 1, 9.0], 5, [4, 5], 'Clutch Middle (#4–5)', '51.3 ODI avg & 2023 WC SF century vs India'],
  ['lfer', 'Lockie Ferguson', 'L. Ferguson', 'New Zealand', 'BOWL', 'RHB', 'FAST', '2016–present', true, [22, 20, 28, 24, 92, 82, 14, 86, 86], [43, 42, 7.0, 82.0, 64, 7.1], [65, 140, 8.8, 74.0, 99, 5.6], [1, 1, 1.0, 25.0, 0, 0], [45, 67, 13.4, 121.8, 46, 8.9], 11, [10, 11], '155kph Express (#10–11)', '4-0-0-3 unprecedented T20 World Cup spell!'],
  ['mhen', 'Matt Henry', 'M. Henry', 'New Zealand', 'BOWL', 'RHB', 'SWING', '2014–present', true, [28, 26, 36, 34, 88, 92, 14, 90, 88], [21, 18, 6.0, 84.0, 27, 8.2], [89, 250, 11.4, 88.0, 162, 5.1], [30, 562, 14.4, 62.0, 116, 3.1], [6, 12, 12.0, 100.0, 2, 10.2], 10, [9, 11], 'Seam Sniper (#9–11)', '8/119 Test series star in India (2024)'],

  // === PAKISTAN (+9 -> 10) ===
  ['babar', 'Babar Azam', 'B. Azam', 'Pakistan', 'BAT', 'RHB', 'NONE', '2015–present', true, [92, 88, 78, 92, 12, 10, 12, 92, 85], [128, 4223, 39.8, 129.2, 0, 0], [126, 6019, 56.2, 88.4, 0, 0], [57, 4120, 43.4, 54.8, 0, 0], [0, 0, 0, 0, 0, 0], 2, [1, 3], 'Cover-Drive Star (#1–3)', 'Fastest to 5,000 ODI runs (97 innings)'],
  ['mriz', 'Mohammad Rizwan', 'M. Rizwan', 'Pakistan', 'WK', 'RHB', 'NONE', '2015–present', true, [86, 84, 76, 88, 12, 10, 12, 93, 88], [106, 3414, 47.4, 125.4, 0, 0], [84, 2418, 41.0, 88.2, 0, 0], [38, 2110, 42.2, 52.0, 0, 0], [0, 0, 0, 0, 0, 0], 1, [1, 4], 'Gritty WK (#1–4)', '47.4 T20I batting average across 106 games'],
  ['fzaman', 'Fakhar Zaman', 'F. Zaman', 'Pakistan', 'BAT', 'LHB', 'NONE', '2017–present', true, [86, 82, 92, 74, 12, 10, 12, 88, 89], [92, 1848, 22.8, 132.9, 0, 0], [85, 3627, 46.5, 93.4, 0, 0], [3, 192, 32.0, 56.0, 0, 0], [0, 0, 0, 0, 0, 0], 1, [1, 2], 'Big-Match Opener (#1–2)', '114 in 2017 Champions Trophy Final & 210* ODI'],
  ['shad', 'Shadab Khan', 'S. Khan', 'Pakistan', 'AR', 'RHB', 'SPIN', '2017–present', true, [72, 76, 82, 68, 14, 12, 85, 90, 86], [104, 679, 17.4, 139.2, 107, 7.1], [70, 855, 25.9, 86.2, 85, 5.2], [6, 300, 33.3, 49.0, 14, 3.3], [0, 0, 0, 0, 0, 0], 7, [6, 8], 'Leg-Spin AR (#6–8)', '107 T20I wickets & athletic fielding'],
  ['hrauf', 'Haris Rauf', 'H. Rauf', 'Pakistan', 'BOWL', 'RHB', 'FAST', '2019–present', true, [18, 16, 22, 20, 91, 80, 14, 92, 84], [79, 110, 8.5, 110.0, 110, 8.1], [46, 82, 7.5, 84.0, 83, 5.7], [1, 12, 6.0, 62.0, 1, 5.9], [0, 0, 0, 0, 0, 0], 11, [10, 11], '150kph Quick (#10–11)', '110 T20I wickets at rapid strike rate'],
  ['nshah', 'Naseem Shah', 'N. Shah', 'Pakistan', 'BOWL', 'RHB', 'SWING', '2019–present', true, [24, 22, 34, 30, 89, 90, 14, 88, 86], [28, 38, 7.6, 88.0, 24, 7.4], [21, 90, 11.2, 90.0, 40, 4.9], [20, 195, 10.8, 42.0, 56, 3.4], [0, 0, 0, 0, 0, 0], 10, [10, 11], 'Young Seam Ace (#10–11)', 'Youngest bowler with Test hat-trick'],
  ['smalik', 'Shoaib Malik', 'S. Malik', 'Pakistan', 'AR', 'RHB', 'SPIN', '2006–2021', false, [78, 86, 78, 80, 14, 12, 72, 90, 88], [124, 2435, 31.2, 125.6, 28, 7.1], [287, 7534, 34.6, 81.9, 158, 4.7], [35, 1898, 35.1, 48.0, 32, 3.2], [7, 52, 13.0, 110.6, 2, 8.6], 5, [4, 6], 'Veteran AR (#4–6)', '7,534 ODI runs & 158 wickets'],
  ['mamir', 'Mohammad Amir', 'M. Amir', 'Pakistan', 'BOWL', 'LHB', 'SWING', '2009–2024', false, [24, 22, 30, 32, 88, 95, 14, 88, 94], [62, 59, 6.6, 84.0, 71, 7.1], [61, 363, 18.2, 72.0, 81, 4.8], [36, 751, 17.5, 48.0, 119, 2.8], [0, 0, 0, 0, 0, 0], 10, [9, 11], 'Final-Swing Ace (#9–11)', '2017 Champions Trophy Final match-winner'],
  ['iftik', 'Iftikhar Ahmed', 'I. Ahmed', 'Pakistan', 'AR', 'RHB', 'SPIN', '2015–present', true, [74, 78, 86, 68, 14, 12, 68, 88, 82], [66, 998, 24.3, 129.1, 8, 7.6], [28, 614, 38.4, 106.0, 16, 5.4], [4, 61, 12.2, 42.0, 1, 3.5], [0, 0, 0, 0, 0, 0], 6, [5, 7], 'Middle Finisher (#5–7)', '106 ODI strike rate finisher'],
]

export const EXTRA_PLAYERS: Player[] = MINI.map((m) => {
  const [id, name, shortName, country, role, hand, bowlingType, eraSpan, activeCF, tArr, t20, odi, test, ipl, idealPos, flexRange, posLabel, milestone] = m
  const traits = mkTraits(tArr)
  const batPeak = (tArr[0] + tArr[1] + Math.max(tArr[2], tArr[3])) / 3
  const bowlPeak = Math.max(tArr[4], tArr[5], tArr[6])
  const peak = role === 'BOWL' ? bowlPeak * 0.8 + tArr[8] * 0.2 : role === 'AR' ? Math.max(batPeak, bowlPeak) * 0.55 + Math.min(batPeak, bowlPeak) * 0.3 + tArr[8] * 0.15 : batPeak * 0.82 + tArr[8] * 0.18
  const credits = Math.max(6.0, Math.min(11.5, Math.round((6 + ((peak - 68) / 30) * 5.2) * 2) / 2))

  return {
    id,
    name,
    shortName,
    country,
    isOverseas: country !== 'India',
    role,
    hand,
    bowlingType,
    eraSpan,
    activeInCurrentForm: activeCF,
    credits,
    allTime: {
      traits,
      formNote: milestone,
      recentHighlight: milestone,
    },
    currentForm: activeCF
      ? {
          traits: mkTraits([
            Math.max(12, tArr[0] - 1),
            Math.max(12, tArr[1] - 1),
            tArr[2],
            tArr[3],
            tArr[4],
            tArr[5],
            tArr[6],
            tArr[7],
            tArr[8],
          ]),
          formNote: milestone,
          recentHighlight: milestone,
        }
      : null,
    records: {
      T20: mkRec(t20),
      ODI: mkRec(odi),
      TEST: mkRec(test),
      IPL: mkRec(ipl),
    },
    milestones: [milestone, `Key ${country} representative (${eraSpan})`],
    bestPosition: {
      idealPos,
      flexRange,
      label: posLabel,
      bowlPhases: bowlingType === 'NONE' ? ['Non-bowler'] : bowlingType === 'SPIN' ? ['Middle Spin Choke'] : bowlingType === 'SWING' ? ['New Ball (PP)'] : ['Middle & Death'],
    },
    conditionFit: {
      excels: bowlingType === 'SPIN' ? ['Spinning Dustbowl', 'Slow Two-Paced Surface'] : bowlingType === 'SWING' ? ['Morning Green Seamer', 'Monsoon Overcast'] : ['Flat Batting Track', 'Balanced Indian Track'],
      watchOut: bowlingType === 'SPIN' ? ['Humid Dewy Evening'] : ['Extreme Cracked Day-4 Surface'],
    },
  }
})
