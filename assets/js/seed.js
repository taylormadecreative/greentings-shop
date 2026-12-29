/* GreenTings practice shop: sample listings and starting settings.
   Everything here is a stand-in. Sample listings are marked sample:true and can be cleared from the seller side.
   Prices, shipping and return numbers are starting points the seller can change.
   Every sample photo shows one piece on its own, because the shop's promise is "one of one". */
(function () {
  'use strict';
  var P = function (name, alt, flaw) {
    return { src: 'assets/samples/' + name + '.webp', thumb: 'assets/samples/' + name + '-s.webp', alt: alt, flaw: !!flaw };
  };
  window.GT_SEED = {
    version: 10,
    /* Starting lines that were reworded. A browser that still holds an old wording gets the new one, unless the owner changed it. */
    reworded: {
      pickupNote: ['Pickup is in Mesquite. You get a text to set the time and place.'],
      sourcing: ['Every piece is picked by hand, one at a time: thrifted and vintage clothes, upcycled designs, accessories, and plants and garden goods.']
    },
    settings: {
      city: 'Mesquite, Texas',
      announce: 'One of one · Created with the earth in mind',
      shipFlat: 6,
      shipFreeOver: 75,
      shipDays: 3,
      pickup: true,
      pickupNote: 'You get a text to set the time and place.',
      returnDays: 7,
      /* Who pays the postage back, how soon a refund goes out, what shape a piece must come back in. Hers to write, so it starts empty. */
      returnNote: '',
      email: '',
      instagram: '',
      threads: '',
      goal: '',
      dropDate: '',
      story: 'GreenTings makes sustainable living accessible through affordable secondhand fashion, upcycled designs, plants and creative lifestyle goods. We will grow a welcoming community centered on reuse, self-expression and environmental learning.',
      /* What the shop carries and who chooses it. The seller can rewrite it in shop settings. */
      sourcing: 'The rack is curated by the founder: secondhand and vintage apparel, original upcycled fashion, eco-conscious accessories and select gardening items.',
      done: {}
    },
    items: [
      { id: 's-mohair', title: 'Cream mohair pullover', category: 'women', type: 'top', brand: 'Handknit, no label', fabric: 'Mohair and wool blend', sizeTag: 'S',
        measures: [['Pit to pit', '20 in'], ['Length', '21 in'], ['Sleeve', '23 in']], condition: 'like-new', flaws: '',
        photos: [P('mohair', 'Cream mohair sweater on a hanger beside a window')], price: 32, cost: 8, daysAgo: 0, notes: 'An open, fuzzy knit with full sleeves and a ribbed hem.' },
      { id: 's-camp', title: 'Pink bloom vacation shirt', category: 'men', type: 'top', brand: 'Vintage, no label', fabric: 'Rayon', sizeTag: 'L',
        measures: [['Pit to pit', '23 in'], ['Length', '28 in']], condition: 'very-good', flaws: '',
        photos: [P('camp-shirt', 'Pink and green floral short sleeve shirt on a black rail')], price: 18, compareAt: 22, cost: 4, daysAgo: 1, notes: 'Short sleeves and a straight hem. Wear it open or buttoned.' },
      { id: 's-peach', title: '70s floral day dress', category: 'women', type: 'dress', brand: 'Vintage, no label', fabric: 'Light cotton', sizeTag: 'M',
        measures: [['Pit to pit', '19 in'], ['Waist', '15 in'], ['Length', '41 in']], condition: 'very-good', flaws: 'Faint mark near the hem.',
        photos: [P('peach-dress', 'Peach floral vintage day dress hanging on a white door'), P('peach-close', 'Close view of the peach floral fabric', true)], price: 28, cost: 6, daysAgo: 1,
        notes: 'Short sleeves, a pointed collar and an easy waist.' },
      { id: 's-bag', title: 'Blush and olive crochet bag', category: 'accessories', type: 'bag', brand: 'Handmade', fabric: 'Cotton cord', sizeTag: 'One size',
        measures: [['Width', '13 in'], ['Height', '11 in'], ['Handle drop', '4 in']], condition: 'like-new', flaws: '',
        photos: [P('crochet-bag', 'Hand holding a crochet bag in blush and olive')], price: 26, cost: 7, daysAgo: 2, notes: 'Thick cotton cord, a round base and a short handle.' },
      { id: 's-boots', title: 'Tan leather lace-up boots', category: 'shoes', type: 'shoes', brand: 'No label', fabric: 'Leather', sizeTag: "US men's 9",
        measures: [['Insole length', '10.75 in']], condition: 'well-loved', flaws: 'Scuffs across both toes. The leather has creased at the ankle.',
        photos: [P('boots', 'Pair of worn brown leather work boots'), P('boots-close', 'Close view of the scuffed boot toes', true)], price: 38, cost: 10, daysAgo: 3, notes: 'Moc-toe stitching and thick soles.' },
      { id: 's-pothos', title: 'Marble queen pothos, 6 inch pot', category: 'home', type: 'plant', brand: 'Not branded', fabric: 'Live plant in a nursery pot', sizeTag: '6 in pot',
        measures: [['Pot width', '6 in'], ['Height', '16 in with vines']], condition: 'like-new', flaws: '', pickupOnly: true,
        photos: [P('pothos', 'Marble queen pothos trailing from a dark pot')], price: 15, cost: 4, daysAgo: 3, notes: 'Trailing vines with cream and green leaves. Comes in its nursery pot.' },
      { id: 's-denim', title: 'Light-wash trucker jacket', category: 'men', type: 'jacket', brand: 'Vintage, tag cut', fabric: 'Denim with a pile-lined collar', sizeTag: 'M',
        measures: [['Pit to pit', '21.5 in'], ['Length', '24 in'], ['Sleeve', '24.5 in']], condition: 'very-good', flaws: '',
        photos: [P('denim-jacket', 'Light wash denim jacket with a sherpa collar on a wall hook')], price: 34, cost: 9, daysAgo: 4, notes: 'Two chest pockets and two side pockets.' },
      { id: 's-lace', title: 'Sage lace party dress', category: 'kids', type: 'dress', brand: 'No label', fabric: 'Cotton lace over a lining', sizeTag: '6',
        measures: [['Pit to pit', '12.5 in'], ['Length', '24 in']], condition: 'very-good', flaws: '',
        photos: [P('lace-dress', 'Sleeveless sage lace dress for a child on a wooden hanger')], price: 14, cost: 3, daysAgo: 5, notes: 'Fully lined. Zips at the back.' },
      { id: 's-pinkset', title: 'Blush piped pajama set', category: 'women', type: 'set', brand: 'No label', fabric: 'Satin jacquard', sizeTag: 'M',
        measures: [['Pit to pit', '21 in'], ['Top length', '25 in'], ['Waist', '14 in, stretches to 18'], ['Inseam', '28 in']], condition: 'like-new', flaws: '',
        photos: [P('pink-set', 'Pink pajama top and pants with white piping on a rail')], price: 22, cost: 5, daysAgo: 6, notes: 'Two pieces. Button top and elastic waist pants.' },
      { id: 's-teacups', title: 'Blue and white teacups, set of two', category: 'home', type: 'home', brand: 'Unmarked', fabric: 'Glazed ceramic', sizeTag: 'Set of 2',
        measures: [['Width', '4.5 in'], ['Height', '2.75 in']], condition: 'very-good', flaws: '',
        photos: [P('teacups', 'Two stacked blue and white floral teacups on a painted shelf')], price: 12, cost: 2, daysAgo: 8, notes: 'Two cups that stack. No chips or cracks.' },
      { id: 's-violet', title: 'Lavender prairie mini dress', category: 'women', type: 'dress', brand: 'Vintage, label faded', fabric: 'Rayon crepe', sizeTag: 'S',
        measures: [['Pit to pit', '17 in'], ['Waist', '13.5 in'], ['Length', '33 in']], condition: 'very-good', flaws: '',
        photos: [P('violet-dress', 'Lavender floral mini dress hanging on a white wall')], price: 24, compareAt: 30, cost: 5, daysAgo: 10, notes: 'Ruffled collar, pintucked front and long sleeves.' },
      { id: 's-bluetee', title: 'Heather blue everyday tee', category: 'men', type: 'top', brand: 'No label', fabric: 'Cotton blend', sizeTag: 'M',
        measures: [['Pit to pit', '19.5 in'], ['Length', '27 in']], condition: 'very-good', flaws: '',
        photos: [P('blue-tee', 'Heather blue t-shirt on a hanger against a white wall')], price: 9, cost: 2, daysAgo: 11, notes: 'Soft from wear, in a good way.' },
      { id: 's-scarf', title: 'Plum chain-print silk scarf', category: 'accessories', type: 'bag', brand: 'Vintage, no label', fabric: 'Silk', sizeTag: 'One size',
        measures: [['Width', '34 in'], ['Height', '34 in']], condition: 'very-good', flaws: '',
        photos: [P('silk-scarf', 'Purple silk scarf with a gold chain print')], price: 14, cost: 3, daysAgo: 13, notes: 'A square scarf with a gold chain border.' }
    ]
  };
})();
