/**
 * Harmonized Alpenglow & Alpine Wilderness Sanctuary Palette for Sanctuary #6 (Data Science).
 *
 * Replaces the broken monochrome neon mint-green sunlight (#a8f0c2) and synthetic dark-green
 * sky/fog (#143229 / #0e241b) with natural golden-hour mountain sunlight (#ffd49e), crisp
 * twilight alpine sky (#1b354a), cool ultramarine-slate shadows (#161f24), glacial turquoise
 * meltwater (#56cfe1), rich multi-tone forest evergreens & autumn larch, and warm alpenglow snow.
 */
export const DATA_SCIENCE_NATURAL_PALETTE = {
  id: 'data-science',
  name: 'Data Science',
  sunDir: [-0.58, 0.56, -0.59],
  sunColor: '#ffd49e',
  skyColor: '#1b354a',
  groundColor: '#161f24',
  fogColor: '#132430',
  fogDensity: 0.0019,
  fogHeight: 44.0,
  canvasGround: '#111c24',
  underpaintingDark: '#19222a',
  underpaintingLight: '#6b757d',
  accent: '#56cfe1',
  secondary: '#ee7b44',
  highlight: '#fff3e6',
  rayColor: '#ffc88a',

  pigments: {
    snowAlpenglow: '#fff3e6',
    snowWarmApricot: '#ffd9b8',
    snowShadowBlue: '#8fa8c8',
    snowDeepCrevasse: '#5d7696',
    graniteSunlit: '#8b857e',
    graniteOchre: '#a4876c',
    graniteMid: '#5b636b',
    graniteSlateShadow: '#2f3944',
    islandCliffDeep: '#1b242e',
    spruceDeep: '#183a2c',
    pineMid: '#285e45',
    pineSunlit: '#478256',
    alpineMoss: '#74a15e',
    meadowGold: '#b8a85c',
    larchAutumn: '#dda15e',
    glacialTarnDeep: '#1c6b82',
    glacialTurquoise: '#56cfe1',
    waterfallFoam: '#e2f8fc',
    contourSubtle: '#7ea18e',
    contourThermal: '#ee7b44',
    windStreamCool: '#9be7f2',
    windStreamGold: '#ffd39b',
  },
}

export const CUSTOM_SANCTUARY_PALETTE = DATA_SCIENCE_NATURAL_PALETTE
export default DATA_SCIENCE_NATURAL_PALETTE
