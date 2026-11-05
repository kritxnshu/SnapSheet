import { PASSPORT_PRESETS } from './passport';

const COUNTRIES = new Set(PASSPORT_PRESETS.map((preset) => preset.country)).size;

// The tools Snapsheet offers, used by the home page and the tool switcher.
export const TOOLS = [
  {
    key: 'passport',
    to: '/passport',
    label: 'Passport and visa photos',
    short: 'Passport photos',
    description: `Auto-framed for ${COUNTRIES} countries, with background removal and a photo check.`,
  },
  {
    key: 'form-photo',
    to: '/form-photo',
    label: 'Form photo and signature',
    short: 'Form uploads',
    description: 'Exact pixels and file size for SSC, IBPS, UPSC, NEET and PAN.',
  },
  {
    key: 'id-copy',
    to: '/id-copy',
    label: 'ID card copy',
    short: 'ID card copy',
    description: 'Both sides of a card on one page at true size, ready to sign.',
  },
  {
    key: 'studio',
    to: '/studio',
    label: 'Print studio',
    short: 'Print studio',
    description: 'Collages, contact sheets and photo prints, measured in millimetres.',
  },
];
