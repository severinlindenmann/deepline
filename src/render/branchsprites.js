// Sprite maps of the merge branches and evolutions (PER-322), merged into MAPS by sprites.js. Facing right, rear left, top half + centre row.
// Lancer: a long nose gun (gold tip). Bulwark: a broad armoured box. Swarmer: a pod hull with small gold pods. Mk III adds wings and size;
// an evolution adds its mark: Arc cyan coils, Rail a second long rail, Warden cyan shield plates, Citadel a gold cross, Matron more pods, Hornet swept gold wings.
export const BRANCH_MAPS = {
  lancer: { top: ['  CW', ' CW234', 'WW12234455'], mid: 'WWW1223cCW4455566eE' },
  lancer3: { top: [' eE', '  eE34', 'W  12345', 'WW1122334455', 'WW11223cC44556'], mid: 'WWW112233cCW4455566666eE' },
  arclancer: { top: [' eE      W', '  eE34  WC', 'W  12345 C', 'WW1122334455W', 'WW11223cC44556C'], mid: 'WWW112233cCW445W5W6W6WWCC' },
  raillancer: { top: [' eE', '  eE34', 'W  12345', 'WW11223344556666666eE', 'WW11223cC44556'], mid: 'WWW112233cCW44555666666666EE' },
  bulwark: { top: [' 34455', 'W2345565', 'WW12344556', 'WW1223cC4556'], mid: 'WWW12233cCW4566' },
  bulwark3: { top: ['  345566', ' 23455665', 'W1234556665', 'WW122344556665', 'WW112233cC445566', 'WW1122334cCW445566'], mid: 'WWW1122334cCWW45566' },
  warden: { top: ['  345566  W', ' 23455665 WC', 'W1234556665 C', 'WW122344556665C', 'WW112233cC445566W', 'WW1122334cCW445566W'], mid: 'WWW1122334cCWW45566 W' },
  citadel: { top: ['  345566', ' 234E5665', 'W123EEE6665', 'WW12234E556665', 'WW112233cC445566', 'WW1122334cCW445566'], mid: 'WWW1122334cCWW4EEE6' },
  swarmer: { top: ['   eE', '  CW23e', 'W1233455', 'WW12234c556'], mid: 'WWW1223cCW4556' },
  swarmer3: { top: ['  eE  eE', ' eEe eEe', '   12345', 'W  1233455', 'WW11223344c556', 'WW112233cCW4556'], mid: 'WWW1122334cCW45566' },
  matron: { top: [' eE eE eE', 'eEeeEeeEe', '   12345e', 'W  1233455E', 'WW11223344c556', 'WW112233cCW4556'], mid: 'WWW1122334cCW45566' },
  hornet: { top: ['eE', ' eEe', '  eE3', '   eE345', 'W   1e23455', 'WW11223e344556', 'WW112233e4cCW556'], mid: 'WWW1122334e4cCWW566' },
};
