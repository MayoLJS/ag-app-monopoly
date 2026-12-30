import type { BoardTileData, ColorGroup, MonopolyCard } from './types';

export const COLOR_GROUP_META: Record<
  ColorGroup,
  { label: string; hex: string; lightBg: string; textHex: string; tileIds: number[] }
> = {
  brown: {
    label: 'Brown',
    hex: '#8B4513',
    lightBg: '#f4e8de',
    textHex: '#ffffff',
    tileIds: [1, 3],
  },
  light_blue: {
    label: 'Light Blue',
    hex: '#38bdf8',
    lightBg: '#e0f2fe',
    textHex: '#0f172a',
    tileIds: [6, 8, 9],
  },
  pink: {
    label: 'Pink',
    hex: '#db2777',
    lightBg: '#fce7f3',
    textHex: '#ffffff',
    tileIds: [11, 13, 14],
  },
  orange: {
    label: 'Orange',
    hex: '#f97316',
    lightBg: '#ffedd5',
    textHex: '#ffffff',
    tileIds: [16, 18, 19],
  },
  red: {
    label: 'Red',
    hex: '#dc2626',
    lightBg: '#fee2e2',
    textHex: '#ffffff',
    tileIds: [21, 23, 24],
  },
  yellow: {
    label: 'Yellow',
    hex: '#eab308',
    lightBg: '#fef9c3',
    textHex: '#0f172a',
    tileIds: [26, 27, 29],
  },
  green: {
    label: 'Green',
    hex: '#16a34a',
    lightBg: '#dcfce7',
    textHex: '#ffffff',
    tileIds: [31, 32, 34],
  },
  dark_blue: {
    label: 'Dark Blue',
    hex: '#1d4ed8',
    lightBg: '#dbeafe',
    textHex: '#ffffff',
    tileIds: [37, 39],
  },
  station: {
    label: 'Stations',
    hex: '#334155',
    lightBg: '#e2e8f0',
    textHex: '#ffffff',
    tileIds: [5, 15, 25, 35],
  },
  utility: {
    label: 'Utilities',
    hex: '#0d9488',
    lightBg: '#ccfbf1',
    textHex: '#ffffff',
    tileIds: [12, 28],
  },
};

export const STREET_COLOR_GROUPS: ColorGroup[] = [
  'brown',
  'light_blue',
  'pink',
  'orange',
  'red',
  'yellow',
  'green',
  'dark_blue',
];

export const LONDON_BOARD_TILES: BoardTileData[] = [
  { id: 0, name: 'GO', shortName: 'GO', kind: 'go' },
  {
    id: 1,
    name: 'Old Kent Road',
    shortName: 'Old Kent Rd',
    kind: 'property',
    group: 'brown',
    price: 60,
    rentTiers: [2, 10, 30, 90, 160, 250],
    houseCost: 50,
    mortgageValue: 30,
  },
  { id: 2, name: 'Community Chest', shortName: 'Comm. Chest', kind: 'community_chest' },
  {
    id: 3,
    name: 'Whitechapel Road',
    shortName: 'Whitechapel',
    kind: 'property',
    group: 'brown',
    price: 60,
    rentTiers: [4, 20, 60, 180, 320, 450],
    houseCost: 50,
    mortgageValue: 30,
  },
  { id: 4, name: 'Income Tax', shortName: 'Income Tax', kind: 'tax', taxAmount: 200 },
  {
    id: 5,
    name: "King's Cross Station",
    shortName: "King's Cross",
    kind: 'station',
    group: 'station',
    price: 200,
    mortgageValue: 100,
  },
  {
    id: 6,
    name: 'The Angel, Islington',
    shortName: 'Angel Islington',
    kind: 'property',
    group: 'light_blue',
    price: 100,
    rentTiers: [6, 30, 90, 270, 400, 550],
    houseCost: 50,
    mortgageValue: 50,
  },
  { id: 7, name: 'Chance', shortName: 'Chance', kind: 'chance' },
  {
    id: 8,
    name: 'Euston Road',
    shortName: 'Euston Rd',
    kind: 'property',
    group: 'light_blue',
    price: 100,
    rentTiers: [6, 30, 90, 270, 400, 550],
    houseCost: 50,
    mortgageValue: 50,
  },
  {
    id: 9,
    name: 'Pentonville Road',
    shortName: 'Pentonville',
    kind: 'property',
    group: 'light_blue',
    price: 120,
    rentTiers: [8, 40, 100, 300, 450, 600],
    houseCost: 50,
    mortgageValue: 60,
  },
  { id: 10, name: 'Jail / Just Visiting', shortName: 'Jail', kind: 'jail' },
  {
    id: 11,
    name: 'Pall Mall',
    shortName: 'Pall Mall',
    kind: 'property',
    group: 'pink',
    price: 140,
    rentTiers: [10, 50, 150, 450, 625, 750],
    houseCost: 100,
    mortgageValue: 70,
  },
  {
    id: 12,
    name: 'Electric Company',
    shortName: 'Electric Co.',
    kind: 'utility',
    group: 'utility',
    price: 150,
    mortgageValue: 75,
  },
  {
    id: 13,
    name: 'Whitehall',
    shortName: 'Whitehall',
    kind: 'property',
    group: 'pink',
    price: 140,
    rentTiers: [10, 50, 150, 450, 625, 750],
    houseCost: 100,
    mortgageValue: 70,
  },
  {
    id: 14,
    name: 'Northumberland Avenue',
    shortName: 'Northumb. Ave',
    kind: 'property',
    group: 'pink',
    price: 160,
    rentTiers: [12, 60, 180, 500, 700, 900],
    houseCost: 100,
    mortgageValue: 80,
  },
  {
    id: 15,
    name: 'Marylebone Station',
    shortName: 'Marylebone',
    kind: 'station',
    group: 'station',
    price: 200,
    mortgageValue: 100,
  },
  {
    id: 16,
    name: 'Bow Street',
    shortName: 'Bow St',
    kind: 'property',
    group: 'orange',
    price: 180,
    rentTiers: [14, 70, 200, 550, 750, 950],
    houseCost: 100,
    mortgageValue: 90,
  },
  { id: 17, name: 'Community Chest', shortName: 'Comm. Chest', kind: 'community_chest' },
  {
    id: 18,
    name: 'Marlborough Street',
    shortName: 'Marlborough',
    kind: 'property',
    group: 'orange',
    price: 180,
    rentTiers: [14, 70, 200, 550, 750, 950],
    houseCost: 100,
    mortgageValue: 90,
  },
  {
    id: 19,
    name: 'Vine Street',
    shortName: 'Vine St',
    kind: 'property',
    group: 'orange',
    price: 200,
    rentTiers: [16, 80, 220, 600, 800, 1000],
    houseCost: 100,
    mortgageValue: 100,
  },
  { id: 20, name: 'Free Parking', shortName: 'Free Parking', kind: 'free_parking' },
  {
    id: 21,
    name: 'Strand',
    shortName: 'Strand',
    kind: 'property',
    group: 'red',
    price: 220,
    rentTiers: [18, 90, 250, 700, 875, 1050],
    houseCost: 150,
    mortgageValue: 110,
  },
  { id: 22, name: 'Chance', shortName: 'Chance', kind: 'chance' },
  {
    id: 23,
    name: 'Fleet Street',
    shortName: 'Fleet St',
    kind: 'property',
    group: 'red',
    price: 220,
    rentTiers: [18, 90, 250, 700, 875, 1050],
    houseCost: 150,
    mortgageValue: 110,
  },
  {
    id: 24,
    name: 'Trafalgar Square',
    shortName: 'Trafalgar Sq',
    kind: 'property',
    group: 'red',
    price: 240,
    rentTiers: [20, 100, 300, 750, 925, 1100],
    houseCost: 150,
    mortgageValue: 120,
  },
  {
    id: 25,
    name: 'Fenchurch St. Station',
    shortName: 'Fenchurch St',
    kind: 'station',
    group: 'station',
    price: 200,
    mortgageValue: 100,
  },
  {
    id: 26,
    name: 'Leicester Square',
    shortName: 'Leicester Sq',
    kind: 'property',
    group: 'yellow',
    price: 260,
    rentTiers: [22, 110, 330, 800, 975, 1150],
    houseCost: 150,
    mortgageValue: 130,
  },
  {
    id: 27,
    name: 'Coventry Street',
    shortName: 'Coventry St',
    kind: 'property',
    group: 'yellow',
    price: 260,
    rentTiers: [22, 110, 330, 800, 975, 1150],
    houseCost: 150,
    mortgageValue: 130,
  },
  {
    id: 28,
    name: 'Water Works',
    shortName: 'Water Works',
    kind: 'utility',
    group: 'utility',
    price: 150,
    mortgageValue: 75,
  },
  {
    id: 29,
    name: 'Piccadilly',
    shortName: 'Piccadilly',
    kind: 'property',
    group: 'yellow',
    price: 280,
    rentTiers: [24, 120, 360, 850, 1025, 1200],
    houseCost: 150,
    mortgageValue: 140,
  },
  { id: 30, name: 'Go To Jail', shortName: 'Go To Jail', kind: 'go_to_jail' },
  {
    id: 31,
    name: 'Regent Street',
    shortName: 'Regent St',
    kind: 'property',
    group: 'green',
    price: 300,
    rentTiers: [26, 130, 390, 900, 1100, 1275],
    houseCost: 200,
    mortgageValue: 150,
  },
  {
    id: 32,
    name: 'Oxford Street',
    shortName: 'Oxford St',
    kind: 'property',
    group: 'green',
    price: 300,
    rentTiers: [26, 130, 390, 900, 1100, 1275],
    houseCost: 200,
    mortgageValue: 150,
  },
  { id: 33, name: 'Community Chest', shortName: 'Comm. Chest', kind: 'community_chest' },
  {
    id: 34,
    name: 'Bond Street',
    shortName: 'Bond St',
    kind: 'property',
    group: 'green',
    price: 320,
    rentTiers: [28, 150, 450, 1000, 1200, 1400],
    houseCost: 200,
    mortgageValue: 160,
  },
  {
    id: 35,
    name: 'Liverpool St. Station',
    shortName: 'Liverpool St',
    kind: 'station',
    group: 'station',
    price: 200,
    mortgageValue: 100,
  },
  { id: 36, name: 'Chance', shortName: 'Chance', kind: 'chance' },
  {
    id: 37,
    name: 'Park Lane',
    shortName: 'Park Lane',
    kind: 'property',
    group: 'dark_blue',
    price: 350,
    rentTiers: [35, 175, 500, 1100, 1300, 1500],
    houseCost: 200,
    mortgageValue: 175,
  },
  { id: 38, name: 'Super Tax', shortName: 'Super Tax', kind: 'tax', taxAmount: 100 },
  {
    id: 39,
    name: 'Mayfair',
    shortName: 'Mayfair',
    kind: 'property',
    group: 'dark_blue',
    price: 400,
    rentTiers: [50, 200, 600, 1400, 1700, 2000],
    houseCost: 200,
    mortgageValue: 200,
  },
];

export const CHANCE_CARDS: MonopolyCard[] = [
  {
    id: 'ch-1',
    deck: 'chance',
    title: 'Advance to GO',
    text: 'Advance to GO. Collect £200 salary.',
    effect: { kind: 'move_to', tileId: 0, collectGo: true },
  },
  {
    id: 'ch-2',
    deck: 'chance',
    title: 'Advance to Trafalgar Square',
    text: 'Advance to Trafalgar Square. If you pass GO, collect £200.',
    effect: { kind: 'move_to', tileId: 24, collectGo: true },
  },
  {
    id: 'ch-3',
    deck: 'chance',
    title: 'Advance to Mayfair',
    text: 'Take a stroll to Mayfair.',
    effect: { kind: 'move_to', tileId: 39, collectGo: false },
  },
  {
    id: 'ch-4',
    deck: 'chance',
    title: 'Advance to Pall Mall',
    text: 'Advance to Pall Mall. If you pass GO, collect £200.',
    effect: { kind: 'move_to', tileId: 11, collectGo: true },
  },
  {
    id: 'ch-5',
    deck: 'chance',
    title: 'Trip to Marylebone Station',
    text: 'Take a trip to Marylebone Station. If you pass GO, collect £200.',
    effect: { kind: 'move_to', tileId: 15, collectGo: true },
  },
  {
    id: 'ch-6',
    deck: 'chance',
    title: 'Nearest Station',
    text: 'Advance to the nearest Station. If owned, pay double rent.',
    effect: { kind: 'move_nearest', target: 'station', multiplier: 2 },
  },
  {
    id: 'ch-7',
    deck: 'chance',
    title: 'Nearest Utility',
    text: 'Advance to the nearest Utility. If owned, pay 10× your dice roll.',
    effect: { kind: 'move_nearest', target: 'utility', multiplier: 10 },
  },
  {
    id: 'ch-8',
    deck: 'chance',
    title: 'Bank Dividend',
    text: 'Bank pays you a dividend of £50.',
    effect: { kind: 'collect', amount: 50 },
  },
  {
    id: 'ch-9',
    deck: 'chance',
    title: 'Building Loan Matures',
    text: 'Your building loan matures. Receive £150!',
    effect: { kind: 'collect', amount: 150 },
  },
  {
    id: 'ch-10',
    deck: 'chance',
    title: 'Crossword Competition',
    text: 'You have won a crossword competition. Collect £100.',
    effect: { kind: 'collect', amount: 100 },
  },
  {
    id: 'ch-11',
    deck: 'chance',
    title: 'Go Back 3 Spaces',
    text: 'Roadworks in Central London — move back 3 spaces.',
    effect: { kind: 'move_relative', offset: -3 },
  },
  {
    id: 'ch-12',
    deck: 'chance',
    title: 'Speeding Fine',
    text: 'Pay a speeding fine of £15.',
    effect: { kind: 'pay', amount: 15 },
  },
  {
    id: 'ch-13',
    deck: 'chance',
    title: 'School Fees',
    text: 'Pay school fees of £150.',
    effect: { kind: 'pay', amount: 150 },
  },
  {
    id: 'ch-14',
    deck: 'chance',
    title: 'General Repairs',
    text: 'Make general repairs on all your properties: £25 per house, £100 per hotel.',
    effect: { kind: 'repairs', perHouse: 25, perHotel: 100 },
  },
  {
    id: 'ch-15',
    deck: 'chance',
    title: 'Go Directly to Jail',
    text: 'Go directly to Jail. Do not pass GO, do not collect £200.',
    effect: { kind: 'go_to_jail' },
  },
  {
    id: 'ch-16',
    deck: 'chance',
    title: 'Get Out of Jail Free',
    text: 'Keep this card until needed or trade it with a family member.',
    effect: { kind: 'get_out_of_jail' },
  },
];

export const COMMUNITY_CHEST_CARDS: MonopolyCard[] = [
  {
    id: 'cc-1',
    deck: 'community_chest',
    title: 'Advance to GO',
    text: 'Advance to GO. Collect £200.',
    effect: { kind: 'move_to', tileId: 0, collectGo: true },
  },
  {
    id: 'cc-2',
    deck: 'community_chest',
    title: 'Bank Error in Your Favour',
    text: 'Bank error in your favour! Collect £200.',
    effect: { kind: 'collect', amount: 200 },
  },
  {
    id: 'cc-3',
    deck: 'community_chest',
    title: 'Sale of Stock',
    text: 'From sale of stock you get £50.',
    effect: { kind: 'collect', amount: 50 },
  },
  {
    id: 'cc-4',
    deck: 'community_chest',
    title: 'Annuity Matures',
    text: 'Holiday fund matures. Receive £100.',
    effect: { kind: 'collect', amount: 100 },
  },
  {
    id: 'cc-5',
    deck: 'community_chest',
    title: 'Income Tax Refund',
    text: 'HMRC Income Tax refund. Collect £20.',
    effect: { kind: 'collect', amount: 20 },
  },
  {
    id: 'cc-6',
    deck: 'community_chest',
    title: 'Family Birthday!',
    text: 'It is your birthday! Collect £10 from every active player.',
    effect: { kind: 'collect_each', amount: 10 },
  },
  {
    id: 'cc-7',
    deck: 'community_chest',
    title: 'Beauty Contest Runner-Up',
    text: 'You won second prize in a baking contest. Collect £10.',
    effect: { kind: 'collect', amount: 10 },
  },
  {
    id: 'cc-8',
    deck: 'community_chest',
    title: 'Inheritance',
    text: 'You inherit £100 from a distant aunt.',
    effect: { kind: 'collect', amount: 100 },
  },
  {
    id: 'cc-9',
    deck: 'community_chest',
    title: 'Consultancy Fee',
    text: 'Receive £25 consultancy fee.',
    effect: { kind: 'collect', amount: 25 },
  },
  {
    id: 'cc-10',
    deck: 'community_chest',
    title: "Doctor's Fee",
    text: "Pay doctor's fee of £50.",
    effect: { kind: 'pay', amount: 50 },
  },
  {
    id: 'cc-11',
    deck: 'community_chest',
    title: 'Hospital Charges',
    text: 'Pay private clinic fee of £100.',
    effect: { kind: 'pay', amount: 100 },
  },
  {
    id: 'cc-12',
    deck: 'community_chest',
    title: 'Insurance Premium',
    text: 'Pay annual insurance premium of £50.',
    effect: { kind: 'pay', amount: 50 },
  },
  {
    id: 'cc-13',
    deck: 'community_chest',
    title: 'Street Repairs',
    text: 'You are assessed for street repairs: £40 per house, £115 per hotel.',
    effect: { kind: 'repairs', perHouse: 40, perHotel: 115 },
  },
  {
    id: 'cc-14',
    deck: 'community_chest',
    title: 'Family Dinner Tab',
    text: 'You picked up the Sunday roast tab! Pay £25 to every active player.',
    effect: { kind: 'pay_each', amount: 25 },
  },
  {
    id: 'cc-15',
    deck: 'community_chest',
    title: 'Go Directly to Jail',
    text: 'Go directly to Jail. Do not pass GO, do not collect £200.',
    effect: { kind: 'go_to_jail' },
  },
  {
    id: 'cc-16',
    deck: 'community_chest',
    title: 'Get Out of Jail Free',
    text: 'Keep this card until needed or trade it with a family member.',
    effect: { kind: 'get_out_of_jail' },
  },
];

export const ALL_CARDS_BY_ID: Record<string, MonopolyCard> = Object.fromEntries(
  [...CHANCE_CARDS, ...COMMUNITY_CHEST_CARDS].map((card) => [card.id, card])
);

export const BOARD_TILE_MAP: Record<number, BoardTileData> = Object.fromEntries(
  LONDON_BOARD_TILES.map((tile) => [tile.id, tile])
);

export const PLAYER_TOKENS = [
  { emoji: '🎩', label: 'Top Hat' },
  { emoji: '🚗', label: 'Roadster' },
  { emoji: '🐕', label: 'Terrier' },
  { emoji: '🚢', label: 'Battleship' },
  { emoji: '👑', label: 'Crown' },
  { emoji: '🚂', label: 'Locomotive' },
  { emoji: '🐈', label: 'Cat' },
  { emoji: '⚓', label: 'Anchor' },
] as const;

export const PLAYER_COLORS = [
  '#10b981', // Emerald
  '#3b82f6', // Royal Blue
  '#f59e0b', // Amber
  '#ec4899', // Rose
  '#06b6d4', // Cyan
  '#f97316', // Tangerine
] as const;

/**
 * Maps tile index (0..39) to 1-indexed CSS Grid (row, col) on an 11x11 board.
 * 0 (GO) is bottom-right (row 11, col 11), proceeding clockwise:
 * - Bottom row (0..10): row 11, col 11..1
 * - Left col (10..20): row 11..1, col 1
 * - Top row (20..30): row 1, col 1..11
 * - Right col (30..39): row 1..10, col 11
 */
export function getTileGridPosition(tileId: number): {
  row: number;
  col: number;
  side: 'bottom' | 'left' | 'top' | 'right' | 'corner';
} {
  if (tileId === 0) return { row: 11, col: 11, side: 'corner' };
  if (tileId === 10) return { row: 11, col: 1, side: 'corner' };
  if (tileId === 20) return { row: 1, col: 1, side: 'corner' };
  if (tileId === 30) return { row: 1, col: 11, side: 'corner' };

  if (tileId > 0 && tileId < 10) {
    return { row: 11, col: 11 - tileId, side: 'bottom' };
  }
  if (tileId > 10 && tileId < 20) {
    return { row: 11 - (tileId - 10), col: 1, side: 'left' };
  }
  if (tileId > 20 && tileId < 30) {
    return { row: 1, col: 1 + (tileId - 20), side: 'top' };
  }
  return { row: 1 + (tileId - 30), col: 11, side: 'right' };
}
