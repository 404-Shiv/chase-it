import type { EraSquad } from './types'

/**
 * Iconic historical era squads across India (2010, 2015, 2020, 2025) and major nations
 * built purely from our 2006–present roster.
 */
export const ERA_SQUADS: EraSquad[] = [
  {
    id: 'ind-2010',
    label: 'IND 2010',
    country: 'India',
    year: 2010,
    format: 'ODI',
    summary: 'Golden Indian core entering the 2011 World Cup triumph: Sachin, Sehwag, Gambhir, Dravid, Dhoni, Yuvraj, Zaheer & Kumble.',
    playerIds: ['st', 'vseh', 'gg', 'rd', 'vk', 'ys', 'msd', 'sgang', 'hs', 'zk', 'ak', 'sraina', 'rj'],
  },
  {
    id: 'ind-2015',
    label: 'IND 2015',
    country: 'India',
    year: 2015,
    format: 'ODI',
    summary: 'Transition powerhouse led by Dhoni with peak Rohit, Kohli, Raina, Ashwin, Jadeja, Shami, Bhuvneshwar & young Axar.',
    playerIds: ['rs', 'vk', 'sraina', 'msd', 'rj', 'ra', 'ap', 'ms', 'bk', 'klr', 'ys', 'gg'],
  },
  {
    id: 'ind-2020',
    label: 'IND 2020',
    country: 'India',
    year: 2020,
    format: 'T20',
    summary: 'Modern white-ball surge featuring Rohit, Kohli, KL Rahul, Pant, Hardik, Jadeja, Bumrah, Shami, Chahal & Kuldeep.',
    playerIds: ['rs', 'vk', 'klr', 'si', 'rp', 'hp', 'rj', 'jb2', 'ms', 'yc', 'ky', 'bk', 'ws', 'sg'],
  },
  {
    id: 'ind-2025',
    label: 'IND 2025',
    country: 'India',
    year: 2025,
    format: 'IPL',
    summary: 'Contemporary Indian superstars + uncapped rockets: Jaiswal, Gill, Abhishek, SKY, Klaasen-era IPL depth, Hardik, Bumrah, Varun & Arshdeep.',
    playerIds: ['yj', 'sg', 'asharma', 'ss', 'sky', 'rp', 'si', 'hp', 'rj', 'ap', 'jb2', 'vc', 'as', 'ky', 'nkr'],
  },
  {
    id: 'aus-2010',
    label: 'AUS 2010',
    country: 'Australia',
    year: 2010,
    format: 'ODI',
    summary: 'Classic Australian dominance: Gilchrist, Ponting, Watson, Warner, Brett Lee, Johnson & young Steve Smith.',
    playerIds: ['ag', 'dw', 'rpont', 'sw', 'ssmith', 'blee', 'mjoh', 'pc'],
  },
  {
    id: 'aus-2023',
    label: 'AUS 2023',
    country: 'Australia',
    year: 2023,
    format: 'ODI',
    summary: 'World Test & ODI Championship winners: Head, Warner, Marsh, Smith, Cummins, Starc & Hazlewood.',
    playerIds: ['th', 'dw', 'sk', 'ssmith', 'pc', 'ms2', 'jh', 'td'],
  },
  {
    id: 'sa-2015',
    label: 'SA 2015',
    country: 'South Africa',
    year: 2015,
    format: 'ODI',
    summary: 'Proteas legends: AB de Villiers, Jacques Kallis, Dale Steyn, Kagiso Rabada, Klaasen & Jansen.',
    playerIds: ['abd', 'jk', 'hk', 'ds', 'kr', 'mj'],
  },
  {
    id: 'sl-2011',
    label: 'SL 2011',
    country: 'Sri Lanka',
    year: 2011,
    format: 'ODI',
    summary: 'Sri Lankan icons: Sangakkara, Malinga, Muralitharan & Pathirana.',
    playerIds: ['ks', 'lm', 'mm', 'mp'],
  },
  {
    id: 'eng-2022',
    label: 'ENG 2022',
    country: 'England',
    year: 2022,
    format: 'T20',
    summary: 'England match-winners: Buttler, Salt, Pietersen, Root & Stokes.',
    playerIds: ['jb', 'ps', 'kp', 'jr', 'bs'],
  },
]
