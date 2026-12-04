import realmAmberImg from '../assets/images/realm_card_amber_hollows_1795774948730.jpg';
import realmFrostbloomImg from '../assets/images/realm_card_frostbloom_skywoods_1795774949730.jpg';
import realmFrozenImg from '../assets/images/realm_card_frozen_peaks_1795774949945.jpg';
import realmWhisperingImg from '../assets/images/realm_card_whispering_woods_1795774948723.jpg';
import type { HudSnapshot, LevelId } from '../game/types';

export interface LevelStoryInfo {
  chapterTitle: string;
  sanctuaryTitle: string;
  backdropImg: string;
  accentHex: string;
  particleHex: string;
  skyTint: string;
  summary: string;
  animalsMentioned: string;
  ecosystemRestored: string;
}

const BASE_URL = import.meta.env.BASE_URL.endsWith('/')
  ? import.meta.env.BASE_URL
  : `${import.meta.env.BASE_URL}/`;

export const LEVEL_STORIES: Record<LevelId, LevelStoryInfo> = {
  1: {
    chapterTitle: 'Chapter I · Emerald Awakening',
    sanctuaryTitle: 'The Starlit Spirit Tree',
    backdropImg: realmWhisperingImg,
    accentHex: '#7cfce7',
    particleHex: '#ffe598',
    skyTint: 'rgba(10, 34, 28, 0.72)',
    summary:
      'Guided by gentle lantern light, Luma glided beneath mossy canopies and moonlit coral pools to mend what had been forgotten.',
    animalsMentioned: 'hedgehogs, fawns, bunnies, songbirds, and river otters',
    ecosystemRestored:
      'Clear water now ripples through the Sunken Coral Grotto, fireflies gather once more around the Starlit Spirit Tree, and the mossy forest floor breathes freely.',
  },
  2: {
    chapterTitle: 'Chapter II · Warmth in the Hollows',
    sanctuaryTitle: 'The Golden Summit Shrine',
    backdropImg: realmAmberImg,
    accentHex: '#ffc574',
    particleHex: '#ffd285',
    skyTint: 'rgba(38, 20, 10, 0.72)',
    summary:
      'Through autumn-crimson groves, glowing crystal caverns, and sudden snowfall, Luma carried kindness into every quiet hollow.',
    animalsMentioned: 'bunnies, hedgehogs, songbirds, fawns, and otters',
    ecosystemRestored:
      'Amethyst cavern streams shine free of litter, warm amber leaves carpet soft burrows, and the Golden Summit beams across the valley.',
  },
  3: {
    chapterTitle: 'Chapter III · Songs Above the Clouds',
    sanctuaryTitle: 'The Prism Heartwood',
    backdropImg: realmFrostbloomImg,
    accentHex: '#94e8ff',
    particleHex: '#b4f5ff',
    skyTint: 'rgba(10, 26, 38, 0.72)',
    summary:
      'Soaring on luminous blossom gusts across floating islands, Luma kept the high skywoods clear and sheltered tiny travelers in the wind.',
    animalsMentioned: 'songbirds, fawns, otters, bunnies, and hedgehogs',
    ecosystemRestored:
      'Sky bridges shimmer without drifting debris, silver frostwood branches hum in harmony, and the Prism Heartwood blooms bright above the mist.',
  },
  4: {
    chapterTitle: 'Chapter IV · Light Against the Frost',
    sanctuaryTitle: 'The Frost Sanctuary Spire',
    backdropImg: realmFrozenImg,
    accentHex: '#ccefff',
    particleHex: '#e6f8ff',
    skyTint: 'rgba(11, 22, 38, 0.74)',
    summary:
      'Across brittle ice ledges and biting mountain gusts, Luma stood beside shivering wildlife and cleared cold litter from snowy dens.',
    animalsMentioned: 'snow hares, river otters, frost robins, hedgehogs, and alpine fawns',
    ecosystemRestored:
      'Snowdrifts sparkle untouched by waste, warm lantern embers glow along every cliffside trail, and the Frost Sanctuary keeps watch over the peaks.',
  },
  5: {
    chapterTitle: 'Chapter V · Heart of the Deep Trail',
    sanctuaryTitle: 'The Grand Crystal Geode Sanctuary',
    backdropImg: `${BASE_URL}assets/aistudio/image_912cc8bc.png`,
    accentHex: '#ffd980',
    particleHex: '#7cfce7',
    skyTint: 'rgba(16, 32, 18, 0.68)',
    summary:
      'Walking deep along the sunlit woodland path past mossy arches and crystal waterfalls, Luma completed their promise to the five realms.',
    animalsMentioned: 'woodland fawns, bunnies, songbirds, hedgehogs, and otters',
    ecosystemRestored:
      'With every trail tidied and every sanctuary awakened, the entire Whispering Forest shines in balance—welcoming all creatures home in peace.',
  },
};

export function buildLevelImpactLine(hud: HudSnapshot): string {
  const story = LEVEL_STORIES[hud.levelId];
  const animalPhrase =
    hud.animalsHelped === 0
      ? `Watched over the ${story.animalsMentioned} resting along the path`
      : hud.animalsHelped >= hud.animalsTotal
        ? `Helped all ${hud.animalsHelped} woodland friends (${story.animalsMentioned}) recover with warm healing light`
        : `Helped ${hud.animalsHelped} of ${hud.animalsTotal} woodland friends (${story.animalsMentioned}) find safety`;

  const trashPhrase =
    hud.trashCollected === 0
      ? 'and cleared the way to the sanctuary.'
      : hud.trashCollected >= hud.trashTotal
        ? `and cleaned every single piece of litter (${hud.trashCollected}/${hud.trashTotal}) from the forest floor!`
        : `and picked up ${hud.trashCollected} pieces of litter so moss and wildflowers can thrive.`;

  return `${animalPhrase} ${trashPhrase}`;
}
