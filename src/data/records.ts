export type MoodCategory =
  | 'Late Night Jazz'
  | 'Ambient Tape'
  | 'Warm Soul'
  | 'Tokyo City Pop';

export type SynthProfile = 'jazz' | 'ambient' | 'soul' | 'citypop';

export interface VinylTrack {
  id: string;
  side: 'A1' | 'A2' | 'B1';
  title: string;
  durationSec: number;
  bpm: number;
  musicalKey: string;
  chords: number[][];
}

export interface VinylRecord {
  id: string;
  catalogNo: string;
  title: string;
  artist: string;
  year: number;
  mood: MoodCategory;
  defaultRpm: 33 | 45;
  coverSrc: string;
  coverAlt: string;
  accentHex: string;
  synthProfile: SynthProfile;
  pressingNote: string;
  linerHeadline: string;
  linerStory: string;
  listeningPairing: string;
  instrumentation: string[];
  tracks: VinylTrack[];
}

export const VINYL_RECORDS: VinylRecord[] = [
  {
    id: 'midnight-shinjuku',
    catalogNo: 'KS-014',
    title: 'Midnight at Shinjuku',
    artist: 'Kenji Sato Quartet',
    year: 1978,
    mood: 'Late Night Jazz',
    defaultRpm: 33,
    coverSrc: '/covers/midnight-kissa.jpg',
    coverAlt:
      'Warm amber pendant lamp glowing inside a dark walnut jazz listening room beside a brass saxophone and rain-streaked window.',
    accentHex: '#E07A38',
    synthProfile: 'jazz',
    pressingNote: '180g Deep Groove Pressing, Tokyo Mono Mix',
    linerHeadline: 'Recorded after last train in a twelve-seat room',
    linerStory:
      'Cut directly to two-track tape after midnight while rain tapped against the alley glass. The upright bass stays close to the ribbon mic, leaving plenty of air around muted horn phrasing and soft Rhodes chords.',
    listeningPairing: 'Low tungsten lamp, dark roast filter coffee, headphones or near-field monitors.',
    instrumentation: ['Tenor Sax', 'Fender Rhodes', 'Upright Bass', 'Brushed Snare'],
    tracks: [
      {
        id: 'ms-1',
        side: 'A1',
        title: 'Rain on Yasukuni Dori',
        durationSec: 168,
        bpm: 74,
        musicalKey: 'Dm9',
        chords: [
          [146.83, 174.61, 220.0, 261.63, 329.63],
          [196.0, 246.94, 293.66, 349.23, 440.0],
          [130.81, 164.81, 196.0, 246.94, 293.66],
          [220.0, 261.63, 329.63, 392.0, 493.88],
        ],
      },
      {
        id: 'ms-2',
        side: 'A2',
        title: 'Last Counter Seat',
        durationSec: 192,
        bpm: 68,
        musicalKey: 'Fmaj7',
        chords: [
          [174.61, 220.0, 261.63, 329.63],
          [164.81, 196.0, 246.94, 293.66],
          [146.83, 174.61, 220.0, 261.63],
          [130.81, 164.81, 196.0, 246.94],
        ],
      },
      {
        id: 'ms-3',
        side: 'B1',
        title: 'Amber Tube Warmup',
        durationSec: 154,
        bpm: 80,
        musicalKey: 'Gm7',
        chords: [
          [196.0, 233.08, 293.66, 349.23],
          [130.81, 164.81, 196.0, 233.08],
          [174.61, 220.0, 261.63, 329.63],
          [146.83, 185.0, 220.0, 261.63],
        ],
      },
    ],
  },
  {
    id: 'amber-tape-drift',
    catalogNo: 'KS-022',
    title: 'Amber Tape Drift',
    artist: 'Mina Takahashi',
    year: 1994,
    mood: 'Ambient Tape',
    defaultRpm: 33,
    coverSrc: '/covers/amber-tape.jpg',
    coverAlt:
      'Minimalist archival cream sleeve printed with burnt copper concentric acoustic arcs and the shadow of a reel-to-reel spool.',
    accentHex: '#C86D3B',
    synthProfile: 'ambient',
    pressingNote: 'Quarter-Inch Reel Transfer, Archival Cream Edition',
    linerHeadline: 'Slow magnetic loops built for unhurried focus',
    linerStory:
      'Every phrase was bounced between two quarter-inch tape machines until the sharp attacks softened into warm harmonic haze. Nothing rushes here: chords bloom slowly, breathe, and dissolve into room tone.',
    listeningPairing: 'Afternoon daylight, open notebook, steady low volume.',
    instrumentation: ['Tape Loops', 'Analog Sine Pad', 'Felt Piano', 'Spring Reverb'],
    tracks: [
      {
        id: 'at-1',
        side: 'A1',
        title: 'Spool Rotation IV',
        durationSec: 210,
        bpm: 60,
        musicalKey: 'Cmaj9',
        chords: [
          [130.81, 196.0, 246.94, 293.66],
          [174.61, 220.0, 261.63, 329.63],
          [164.81, 196.0, 246.94, 293.66],
          [146.83, 220.0, 261.63, 329.63],
        ],
      },
      {
        id: 'at-2',
        side: 'A2',
        title: 'Cotton Paper Study',
        durationSec: 185,
        bpm: 56,
        musicalKey: 'Am9',
        chords: [
          [220.0, 261.63, 329.63, 392.0],
          [174.61, 220.0, 261.63, 349.23],
          [130.81, 164.81, 246.94, 293.66],
          [196.0, 246.94, 293.66, 392.0],
        ],
      },
      {
        id: 'at-3',
        side: 'B1',
        title: 'Quiet Oxide',
        durationSec: 204,
        bpm: 62,
        musicalKey: 'Fmaj9',
        chords: [
          [174.61, 261.63, 329.63, 392.0],
          [146.83, 220.0, 261.63, 329.63],
          [130.81, 196.0, 246.94, 329.63],
          [196.0, 246.94, 329.66, 440.0],
        ],
      },
    ],
  },
  {
    id: 'velvet-sunday-brew',
    catalogNo: 'KS-031',
    title: 'Velvet Sunday Brew',
    artist: 'Haru and The Warm Tones',
    year: 1975,
    mood: 'Warm Soul',
    defaultRpm: 45,
    coverSrc: '/covers/velvet-sunday.jpg',
    coverAlt:
      'Morning sunlight through wooden blinds falling across a speckled ceramic pour-over coffee carafe and linen tablecloth.',
    accentHex: '#D47B34',
    synthProfile: 'soul',
    pressingNote: '45 RPM Audiophile Cut, Wide Dynamic Groove',
    linerHeadline: 'Sunlit pocket grooves pressed at 45 RPM',
    linerStory:
      'Mastered at 45 RPM for wider groove excursion and crisp transient punch. Warm electric piano voicings sit right in the pocket beside a gentle sub bassline made for slow Sunday mornings.',
    listeningPairing: 'Morning pour-over, open window blinds, speakers at arm reach.',
    instrumentation: ['Wurlitzer 200A', 'Muted Bass', 'Tape Percussion', 'Organ Swell'],
    tracks: [
      {
        id: 'vs-1',
        side: 'A1',
        title: 'First Bloom Pour',
        durationSec: 162,
        bpm: 88,
        musicalKey: 'Ebmaj7',
        chords: [
          [155.56, 196.0, 233.08, 293.66],
          [130.81, 155.56, 196.0, 233.08],
          [174.61, 207.65, 261.63, 311.13],
          [116.54, 174.61, 207.65, 261.63],
        ],
      },
      {
        id: 'vs-2',
        side: 'A2',
        title: 'Linen & Blinds',
        durationSec: 176,
        bpm: 84,
        musicalKey: 'Bbmaj7',
        chords: [
          [116.54, 174.61, 220.0, 293.66],
          [155.56, 196.0, 233.08, 293.66],
          [130.81, 174.61, 207.65, 261.63],
          [174.61, 220.0, 261.63, 311.13],
        ],
      },
      {
        id: 'vs-3',
        side: 'B1',
        title: 'Porch Afternoon',
        durationSec: 150,
        bpm: 92,
        musicalKey: 'Abmaj7',
        chords: [
          [207.65, 261.63, 311.13, 392.0],
          [174.61, 207.65, 261.63, 311.13],
          [155.56, 196.0, 233.08, 293.66],
          [130.81, 174.61, 207.65, 261.63],
        ],
      },
    ],
  },
  {
    id: 'pacific-1984-fm',
    catalogNo: 'KS-040',
    title: 'Pacific 1984 FM',
    artist: 'Nagi Horizon',
    year: 1984,
    mood: 'Tokyo City Pop',
    defaultRpm: 33,
    coverSrc: '/covers/coastal-fm.jpg',
    coverAlt:
      'Gouache twilight scene of a classic coupe parked on a palm-lined coastal overlook above a bay reflecting apricot sunset light.',
    accentHex: '#E07A38',
    synthProfile: 'citypop',
    pressingNote: 'Stereo FM Broadcast Master, Virgin Vinyl',
    linerHeadline: 'Late-evening coastal drive down Route 134',
    linerStory:
      'Bright chorus-laced electric keys and crisp major-seventh changes capture the stretch of highway between Enoshima and Hayama right as dusk settles over the water.',
    listeningPairing: 'Evening drive nostalgia, warm stereo balance, medium volume.',
    instrumentation: ['DX7 Keys', 'Slap Bass', 'Chorus Synth', 'Linn Groove'],
    tracks: [
      {
        id: 'pf-1',
        side: 'A1',
        title: 'Enoshima Overlook',
        durationSec: 188,
        bpm: 102,
        musicalKey: 'Gmaj7',
        chords: [
          [196.0, 246.94, 293.66, 369.99],
          [164.81, 196.0, 246.94, 293.66],
          [220.0, 261.63, 329.63, 392.0],
          [146.83, 220.0, 261.63, 329.63],
        ],
      },
      {
        id: 'pf-2',
        side: 'A2',
        title: 'Apricot Taillights',
        durationSec: 172,
        bpm: 98,
        musicalKey: 'Dmaj7',
        chords: [
          [146.83, 185.0, 220.0, 277.18],
          [246.94, 293.66, 369.99, 440.0],
          [164.81, 196.0, 246.94, 293.66],
          [220.0, 277.18, 329.63, 392.0],
        ],
      },
      {
        id: 'pf-3',
        side: 'B1',
        title: 'Harbor Signal 81.3',
        durationSec: 196,
        bpm: 106,
        musicalKey: 'Bm7',
        chords: [
          [246.94, 293.66, 369.99, 440.0],
          [164.81, 196.0, 246.94, 293.66],
          [220.0, 277.18, 329.63, 392.0],
          [146.83, 220.0, 277.18, 329.63],
        ],
      },
    ],
  },
];

export const MOOD_FILTERS: Array<'All' | MoodCategory> = [
  'All',
  'Late Night Jazz',
  'Ambient Tape',
  'Warm Soul',
  'Tokyo City Pop',
];
