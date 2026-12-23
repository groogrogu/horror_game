// Quests and endings. The rules that use them are in game.js.

// Two story quests. Each needs three things, and each leads to its own ending.
const STORY_QUESTS = {
  truck: {
    name: 'Fix the Truck', icon: 'battery', ready: 'You have every part. Go to the truck to leave. The road opens on day 3.', done: 'You drove away.',
    parts: {
      cells: { name: 'the car battery', where: 'search the car', spot: 'the car' },
      fuel: { name: 'the fuel can', where: 'search the tent', spot: 'the tent' },
      plugs: { name: 'the spark plugs', where: 'search the crates', spot: 'the crates' },
    },
  },
  ada: {
    name: "Ada's Things", icon: 'bed', ready: 'You have everything she lost. Bring it to the old graves at night.', done: 'Ada is at peace.',
    parts: {
      photo: { name: 'her photograph', where: 'search the table in the cabin', spot: 'the table' },
      doll: { name: 'her doll', where: 'search the well with a rope, made from 3 wool', spot: 'the well bucket' },
      locket: { name: 'her locket', where: 'dig 2 blocks down at the red X near the standing stones' },
    },
  },
};

// Side quests give a reward. To add one: write a line here and call progress('its-id') in game.js where it happens.
const SIDE_QUESTS = {
  cook: { name: 'Camp Kitchen', task: 'Cook 5 pieces of meat', goal: 5, icon: 'cooked', reward: ['battery', 3] },
  fire: { name: 'Keep It Burning', task: 'Keep the campfire lit for a whole night without sleeping', goal: 1, icon: 'wood', reward: ['food', 5] },
  home: { name: 'Home Sweet Home', task: 'Put a bed, a chest and a crafting table in the cabin', goal: 3, icon: 'chest', reward: ['stone', 16] },
  hunter: { name: 'Ghost Hunter', task: 'Drive the ghost away 3 times', goal: 3, icon: 'sword', reward: ['sword2', 1] },
};

const ENDINGS = {
  sunrise: { name: 'Sunrise', clue: 'Survive five nights.', text: 'The radio crackles. Someone is coming up the road with their headlights on. You made it through five nights, and the fire never let her in.' },
  road: { name: 'The Road Out', clue: 'Some things here still run, if you find the parts.', text: 'The truck coughs, then roars. You drive until the trees are gone. In the mirror a small white shape stands by the road, waving, or asking you to come back.' },
  rest: { name: 'At Rest', clue: 'She lost three things. Bring them home at night.', text: 'She holds the doll, then the locket, then the photograph. For the first time she has a face. "Thank you," says Ada Pine, and the forest goes quiet.\n\nShe will not hunt you any more.' },
  hers: { name: 'One of Hers', clue: 'Let her find you five times.', text: 'The fifth time, it does not hurt. The cold feels like home. Tonight there are two shapes between the trees, and a stranger is lighting a fire.' },
};
