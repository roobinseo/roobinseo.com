/* Facts shown in the hero, one at random per visit. Add or edit freely:
   each entry is one sentence about Robin, written in first person. */
export const FACTS = [
  "I built a convolutional neural network from scratch, autodiff engine and all, in NumPy. It matched PyTorch on MNIST.",
  "I spent months tracking where the minimum of the power tower x^x^x^…^x moves as the tower grows taller.",
  "My favorite way to do the Gaussian integral is Feynman's trick: differentiate under the integral sign.",
  "I'm chief scientist on a NASA L'SPACE mission concept, studying ice hidden in the Moon's permanently shadowed craters.",
  "I've chaired a NASA proposal review panel.",
  "I co-own a restaurant called Bi Bim Bab in Novi, Michigan.",
  "I'm co-founder and CEO of Express Byte, an automated food startup at Berkeley.",
  "At Hanon Systems, I worked on an LLM-powered data program that identified $11.5M in recoverable costs.",
  "I taught math at Think Academy, where about 2% of instructor applicants get in.",
  "At Hirschmann, I automated the RF analysis for a car's shark-fin antenna.",
  "I'm building Mei Mei, an AI assistant that spots problems in a restaurant's sales, staffing and finances.",
  "At Berkeley's Space Sciences Lab, I built a tool that lines up particle-flux peaks with where the spacecraft actually was.",
  "I'm a research assistant on ButterflAI 2.0 at NASA's COFFIES center, using AI to study the Sun.",
  "I worked out the inertia tensor of a rod whose shape keeps changing.",
  "The name at the top of this page is a memory stored in a Hopfield network. Move your cursor over it to heat it up.",
  "I make videos as @itsroobinseo.",
];

/* Draws without repeats until every fact has been seen, remembered across visits. */
export function nextFact() {
  const KEY = 'roobinseo:facts';
  let bag = [];
  try { bag = JSON.parse(localStorage.getItem(KEY)) || []; } catch {}
  bag = bag.filter(i => i < FACTS.length);
  if (!bag.length) {
    bag = FACTS.map((_, i) => i);
    for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; }
  }
  const i = bag.pop();
  try { localStorage.setItem(KEY, JSON.stringify(bag)); } catch {}
  return FACTS[i];
}
