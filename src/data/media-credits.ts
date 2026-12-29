/** Photos shown on the stage screens. All are CC0 on Wikimedia Commons and show no recognisable face. */
const page = (file: string) => `https://commons.wikimedia.org/wiki/File:${file}`
export const MEDIA_CREDITS = [
  { file: 'beams-crowd.jpg', title: 'Smoke and light beams', author: 'Daniel Robert', license: 'CC0', url: page('Smoke_and_light_beams_(Unsplash).jpg') },
  { file: 'blue-smoke.jpg', title: 'Concert-Smoke', author: 'Raphael Schaller', license: 'CC0', url: page('Concert-Smoke_(Unsplash).jpg') },
  { file: 'red-guitar.jpg', title: 'Guitarist bathed in red light', author: 'Sergio Alejandro Ortiz', license: 'CC0', url: page('Guitarist_bathed_in_red_light_(Unsplash).jpg') },
  { file: 'frontman.jpg', title: 'Frontman in blue light', author: 'Jorge Gordo', license: 'CC0', url: page('Frontman_in_blue_light_(Unsplash).jpg') },
  { file: 'hands.jpg', title: 'Concert crowd', author: 'Hannah Rodrigo', license: 'CC0', url: page('Concert_crowd_(Unsplash).jpg') },
  { file: 'spot-guitar.jpg', title: 'Guitarist in the spotlight', author: 'Linda Xu', license: 'CC0', url: page('Guitarist_in_the_spotlight_(Unsplash).jpg') },
]
