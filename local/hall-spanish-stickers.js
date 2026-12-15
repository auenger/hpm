import {wordStickers} from './common-room-stickers.js';

const folder='local/hall-spanish/stickers/';
const art={
  girl:folder+'girl.webp', cabin:folder+'cabin.webp', doll:folder+'doll.webp',
  wrist:folder+'wrist.webp', bath:folder+'bath.webp', company:folder+'company.webp',
  spider:'sprites/d86e0eacc854c7/6.webp', web:'pictures/image/2d52d12d.webp',
  sun:'pictures/image/61655611.webp'
};

// Keep the same illustration through each question and reply. In the full
// sentence, the pictures change as each noun is spoken.
const words=[
  [3.05,4.94,'spider'],[4.95,6.30,'girl'],[6.30,7.93,'cabin'],
  [7.933,9.40,'doll'],[9.40,10.999,'wrist'],[10.999,12.866,'bath'],
  [12.866,14.699,'company'],[17.766,19.21,'sun'],[19.21,20.598,'cabin'],
  [20.599,21.799,'girl'],
  [21.80,23.599,'spider'],[23.60,24.598,'web'],[24.599,26.36,'company']
];
export function hallStickers(renderer) {
  return wordStickers(renderer,words,art);
}
