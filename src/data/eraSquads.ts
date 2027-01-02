import type { EraSquad } from './types'

/**
 * Rich historical era squads (20+ players per major squad) matching the
 * era-based country drafting experience across 10 cricketing nations.
 */
export const ERA_SQUADS: EraSquad[] = [
  {
    id: 'ind-2010',
    label: 'IND 2010',
    country: 'India',
    year: 2010,
    format: 'ODI',
    summary: 'Golden Indian core: Sachin, Sehwag, Gambhir, Dravid, Dhoni, Yuvraj, Raina, Kohli, Zaheer, Harbhajan, Kumble, Ashwin & more.',
    playerIds: [
      'st', 'vseh', 'gg', 'rd', 'vk', 'ys', 'msd', 'sgang', 'hs', 'zk', 'ak',
      'sraina', 'rj', 'rs', 'ra', 'ishant', 'umesh', 'mvij', 'dkar', 'ruth', 'amish', 'pchaw',
    ],
  },
  {
    id: 'ind-2015',
    label: 'IND 2015',
    country: 'India',
    year: 2015,
    format: 'ODI',
    summary: 'Dhoni-led transition powerhouse: Rohit, Dhawan, Kohli, Rahane, Pujara, Raina, Jadeja, Ashwin, Shami, Bhuvi, Umesh & more.',
    playerIds: [
      'rs', 'sdhaw', 'vk', 'sraina', 'arah', 'cpuj', 'msd', 'rj', 'ra', 'ap', 'ms',
      'bk', 'klr', 'ys', 'gg', 'umesh', 'ishant', 'aray', 'dkar', 'mpand', 'mshar', 'mvij',
    ],
  },
  {
    id: 'ind-2020',
    label: 'IND 2020',
    country: 'India',
    year: 2020,
    format: 'T20',
    summary: 'Modern white-ball surge: Rohit, Dhawan, Kohli, KL Rahul, Shreyas, SKY, Pant, Hardik, Jadeja, Bumrah, Shami, Chahal & Kuldeep.',
    playerIds: [
      'rs', 'sdhaw', 'vk', 'klr', 'si', 'sky', 'rp', 'hp', 'rj', 'jb2', 'ms', 'yc', 'ky',
      'bk', 'ws', 'sg', 'dchah', 'natar', 'sthak', 'ikish', 'dkar', 'ap',
    ],
  },
  {
    id: 'ind-2025',
    label: 'IND 2025',
    country: 'India',
    year: 2025,
    format: 'IPL',
    summary: 'Current superstars + breakout finishers: Jaiswal, Gill, Abhishek, Samson, SKY, Tilak, Rinku, Pant, Hardik, Bumrah, Varun & Arshdeep.',
    playerIds: [
      'yj', 'sg', 'asharma', 'ss', 'sky', 'tverm', 'rp', 'si', 'hp', 'rj', 'ap', 'jb2',
      'vc', 'as', 'ky', 'nkr', 'sdube', 'rpara', 'djure', 'ikish', 'hrana', 'ds', 'ms', 'pkum',
    ],
  },
  {
    id: 'aus-2010',
    label: 'AUS 2010',
    country: 'Australia',
    year: 2010,
    format: 'ODI',
    summary: 'Classic Australian dominance: Hayden, Gilchrist, Ponting, Clarke, Hussey, Watson, Warner, Lee, Johnson, Siddle & Lyon.',
    playerIds: [
      'mhayd', 'ag', 'dw', 'rpont', 'mclar', 'mhuss', 'sw', 'ssmith', 'blee', 'mjoh',
      'psidd', 'nlyon', 'afinc', 'ms2', 'pc', 'ukhaw', 'jh', 'gmaxw',
    ],
  },
  {
    id: 'aus-2023',
    label: 'AUS 2023',
    country: 'Australia',
    year: 2023,
    format: 'ODI',
    summary: 'WTC & ODI World Cup champions: Head, Warner, Marsh, Smith, Labuschagne, Maxwell, Green, Stoinis, Carey, Cummins, Starc & Zampa.',
    playerIds: [
      'th', 'dw', 'sk', 'ssmith', 'mlabu', 'ukhaw', 'gmaxw', 'mstoi', 'cgree', 'acare',
      'jingl', 'jfm', 'pc', 'ms2', 'jh', 'azamp', 'nlyon', 'wagar', 'td', 'afinc',
    ],
  },
  {
    id: 'sl-2011',
    label: 'SL 2011',
    country: 'Sri Lanka',
    year: 2011,
    format: 'ODI',
    summary: 'Sri Lankan icons: Dilshan, Tharanga, Sangakkara, Jayawardene, Mathews, Thisara, Kulasekara, Herath, Mendis, Malinga & Murali.',
    playerIds: [
      'tdil', 'uthar', 'ks', 'mjaya', 'amat', 'tpere', 'nkula', 'rhera', 'amend',
      'lm', 'mm', 'slakm', 'dchan', 'kpere', 'kmen', 'casa', 'whas', 'mp',
    ],
  },
  {
    id: 'sl-2023',
    label: 'SL 2023',
    country: 'Sri Lanka',
    year: 2023,
    format: 'ODI',
    summary: 'Next-gen Lions: Nissanka, Kusal Mendis, Kusal Perera, Asalanka, Dhananjaya, Shanaka, Hasaranga, Theekshana & Pathirana.',
    playerIds: [
      'pniss', 'kmen', 'kpere', 'casa', 'ddsil', 'dshan', 'amat', 'dchan', 'whas',
      'mthee', 'mp', 'tdil', 'ks', 'mjaya', 'lm', 'mm', 'nkula',
    ],
  },
  {
    id: 'eng-2019',
    label: 'ENG 2019',
    country: 'England',
    year: 2019,
    format: 'ODI',
    summary: 'World Cup winners & Test legends: Roy, Bairstow, Buttler, Root, Morgan, Stokes, Moeen, Woakes, Archer, Wood, Rashid, Broad & Anderson.',
    playerIds: [
      'jroy', 'jbair', 'jb', 'jr', 'emorg', 'bs', 'mali', 'cwoak', 'jarch', 'mwood',
      'arash', 'scur', 'lliv', 'ahale', 'dmala', 'sbroa', 'jande', 'acook', 'ibell', 'gswan',
    ],
  },
  {
    id: 'eng-2025',
    label: 'ENG 2025',
    country: 'England',
    year: 2025,
    format: 'T20',
    summary: 'Bazball & explosive white-ball core: Salt, Duckett, Buttler, Brook, Root, Jacks, Livingstone, Stokes, Curran, Archer, Wood & Rashid.',
    playerIds: [
      'ps', 'bduck', 'jb', 'hbroo', 'jr', 'wbjac', 'lliv', 'bs', 'scur', 'mali',
      'jarch', 'mwood', 'arash', 'cwoak', 'zcraw', 'jbair', 'jroy', 'kp',
    ],
  },
  {
    id: 'sa-2015',
    label: 'SA 2015',
    country: 'South Africa',
    year: 2015,
    format: 'ODI',
    summary: 'Proteas golden generation: Graeme Smith, Amla, de Kock, Faf, AB de Villiers, Kallis, Duminy, Miller, Steyn, Morkel, Philander & Tahir.',
    playerIds: [
      'gsmit', 'hamla', 'qdk', 'faf', 'abd', 'jk', 'jpdum', 'dmil', 'ds', 'mmork',
      'vphil', 'itahi', 'kr', 'tbavu', 'kmaha', 'hk',
    ],
  },
  {
    id: 'sa-2024',
    label: 'SA 2024',
    country: 'South Africa',
    year: 2024,
    format: 'T20',
    summary: '2024 T20 WC finalists & 2025 WTC champs: de Kock, Rickelton, Markram, Bavuma, Klaasen, Miller, Stubbs, Jansen, Rabada, Nortje, Ngidi & Maharaj.',
    playerIds: [
      'qdk', 'rrick', 'amark', 'tbavu', 'hk', 'dmil', 'tstub', 'mj', 'kr', 'anort',
      'lngid', 'kmaha', 'gcoet', 'faf', 'abd', 'ds',
    ],
  },
  {
    id: 'wi-2016',
    label: 'WI 2016',
    country: 'West Indies',
    year: 2016,
    format: 'T20',
    summary: '2x T20 World Champions: Gayle, Lewis, Samuels, Pollard, Bravo, Sammy, Russell, Narine, Holder & Roach.',
    playerIds: [
      'cg', 'elewi', 'msamu', 'kpoll', 'dbravo', 'dsamm', 'ar', 'sn', 'jhold', 'kroach',
      'np', 'shet', 'rpow', 'shope', 'bking',
    ],
  },
  {
    id: 'wi-2024',
    label: 'WI 2024',
    country: 'West Indies',
    year: 2024,
    format: 'T20',
    summary: 'Modern Caribbean firepower: King, Lewis, Hope, Pooran, Hetmyer, Powell, Mayers, Russell, Shepherd, Holder, Hosein, Joseph & Shamar.',
    playerIds: [
      'bking', 'elewi', 'shope', 'np', 'shet', 'rpow', 'kmaye', 'ar', 'rshep', 'jhold',
      'ahose', 'ajose', 'sjose', 'kroach', 'sn', 'cg',
    ],
  },
  {
    id: 'nz-2019',
    label: 'NZ 2019',
    country: 'New Zealand',
    year: 2019,
    format: 'ODI',
    summary: 'Black Caps classics: McCullum, Guptill, Williamson, Taylor, Latham, Vettori, Southee, Boult, Henry, Ferguson & Wagner.',
    playerIds: [
      'bmcc', 'mgupt', 'kw', 'rtay', 'tlath', 'dvett', 'tsout', 'tb', 'mhen', 'lfer',
      'nwagn', 'msan', 'dcon', 'rrav', 'dmit', 'kjami',
    ],
  },
  {
    id: 'nz-2023',
    label: 'NZ 2023',
    country: 'New Zealand',
    year: 2023,
    format: 'ODI',
    summary: 'Modern Black Caps: Conway, Ravindra, Young, Williamson, Mitchell, Phillips, Latham, Santner, Chapman, Henry, Ferguson, Boult & Jamieson.',
    playerIds: [
      'dcon', 'rrav', 'wyoun', 'kw', 'dmit', 'gphil', 'tlath', 'msan', 'mchap', 'mhen',
      'lfer', 'tb', 'kjami', 'tsout', 'nwagn',
    ],
  },
  {
    id: 'pak-2017',
    label: 'PAK 2017',
    country: 'Pakistan',
    year: 2017,
    format: 'ODI',
    summary: 'Champions Trophy winners: Fakhar, Babar, Younis, Misbah, Malik, Sarfaraz, Afridi, Shadab, Ajmal, Amir, Hasan Ali & Wahab.',
    playerIds: [
      'fzaman', 'babar', 'youni', 'misba', 'smalik', 'sarfa', 'safr', 'shad', 'sajma',
      'mamir', 'hali', 'wriaz', 'mriz', 'imam', 'nshah',
    ],
  },
  {
    id: 'pak-2022',
    label: 'PAK 2022',
    country: 'Pakistan',
    year: 2022,
    format: 'T20',
    summary: 'Pace battery + openers: Rizwan, Babar, Fakhar, Ayub, Shakeel, Imam, Iftikhar, Shadab, Hasan, Rauf, Naseem & Amir.',
    playerIds: [
      'mriz', 'babar', 'fzaman', 'sayub', 'sshak', 'imam', 'iftik', 'shad', 'hali',
      'hrauf', 'nshah', 'mamir', 'smalik', 'sarfa',
    ],
  },
  {
    id: 'ban-2023',
    label: 'BAN 2023',
    country: 'Bangladesh',
    year: 2023,
    format: 'ODI',
    summary: 'Bangladesh Tigers core: Tamim, Litton, Shanto, Shakib, Mushfiqur, Mahmudullah, Hridoy, Miraz, Taskin, Mustafizur & Mashrafe.',
    playerIds: [
      'tamim', 'litto', 'shant', 'shaki', 'mushi', 'mahmu', 'thrid', 'mehid',
      'taski', 'mfizr', 'mashr',
    ],
  },
  {
    id: 'afg-2025',
    label: 'AFG 2025',
    country: 'Afghanistan',
    year: 2025,
    format: 'ODI',
    summary: 'Afghanistan giant-killers: Gurbaz, Ibrahim, Shahzad, Rahmat, Shahidi, Najibullah, Nabi, Omarzai, Naib, Rashid, Mujeeb, Farooqi & Naveen.',
    playerIds: [
      'rgurb', 'izad', 'mshah', 'rshah', 'hshah', 'nzadr', 'mnabi', 'aomar', 'gnaib',
      'kjanat', 'rk', 'mujeeb', 'ffar', 'naveen', 'nw',
    ],
  },
]

/**
 * Generates a fresh random sequence of era squad IDs (avoiding back-to-back
 * repeats of the same country) so every player in a Dual or Room shares the
 * exact same random country/era draft simulation.
 */
export function generateRandomEraSequence(length = 20): string[] {
  const result: string[] = []
  let prevCountry: string | null = null
  let prevId: string | null = null
  for (let i = 0; i < length; i++) {
    let pool = ERA_SQUADS.filter((e) => e.country !== prevCountry)
    if (pool.length === 0) pool = ERA_SQUADS.filter((e) => e.id !== prevId)
    if (pool.length === 0) pool = ERA_SQUADS
    const picked = pool[Math.floor(Math.random() * pool.length)]
    result.push(picked.id)
    prevCountry = picked.country
    prevId = picked.id
  }
  return result
}
