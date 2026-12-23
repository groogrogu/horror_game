// The cutscenes. Each one is a list of shots:
//   len: seconds, text: subtitle, day: 0 night to 1 day, old: true for the brown 1931 look,
//   cam(k): where the camera is and what it looks at, play(k, s, a): moves the actors. k goes 0 to 1, s is seconds, a has the helpers from game.js.
const ROAD = 400, VILLAGE = 800, SHAFT = 1200;          // where the film sets stand, far away from the forest
const mix = (a, b, k) => a + (b - a) * k;

const SCENES = {
  intro: { name: 'How you got here', shots: [
    { len: 5.5, text: 'December. The radio said the forest road was quicker.', cam: k => { const z = ROAD - 50 + k * 45; return [6, 2, z + 11, 0, 1.1, z]; },
      play: (k, s, a) => { a.truck(0, ROAD - 50 + k * 45, 0); a.engine(); } },
    { len: 5, text: 'There were no other cars. After an hour, there was no radio.', cam: k => { const z = ROAD - 40 + k * 40; return [1.2, 3.1, z - 7.5, 0, 1.2, z + 9]; },
      play: (k, s, a) => { a.truck(0, ROAD - 40 + k * 40, 0); a.engine(); } },
    { len: 3.2, text: 'Then there was somebody in the road.', cam: k => { const z = ROAD - 4 + k * 13; return [.9, 2.7, z - 6.5, 0, 1.3, z + 9]; },
      play: (k, s, a) => { a.truck(0, ROAD - 4 + k * 13, 0); a.ghost(0, ROAD + 20, Math.PI, .9); a.engine(); a.once('see', () => Sound.moan()); } },
    { len: 2.4, text: 'You turned the wheel.', cam: k => [-2.2, 1.5, ROAD + 25, mix(0, 4, k), 1.2, ROAD + mix(10, 17, k)],
      play: (k, s, a) => { a.truck(mix(0, 7, k * k), ROAD + mix(7, 18, k), k * .9); a.ghost(0, ROAD + 20, 2.6, .9); a.once('skid', () => { Sound.shriek(); Sound.skid(); }); } },
    { len: 5.5, text: 'The engine would not start again. But through the trees, someone had left a fire burning.', cam: (k, a) => [a.wreck.x - 6 + k, 2.6, a.wreck.z - 6, a.wreck.x, 1.2, a.wreck.z],
      play: (k, s, a) => { a.once('crash', () => Sound.fall()); a.hero(a.wreck.x - 2.2 - k * 1.6, a.wreck.z - 1 - k * 2.6, Math.atan2(-1.6, -2.6), true); a.headlights(a.wreck.x, a.wreck.z, a.wreck.a, Math.random() < .15 ? .3 : 1); } },
    { len: 5.5, text: 'There was a cabin, an axe, and nobody at all.', day: k => k * .7, cam: k => [mix(-6, -4.5, k), 2.2, 6.5, .6, 1.1, 0],
      play: (k, s, a) => { a.fire(1.6); a.hero(mix(5.5, 2.3, Math.min(1, k * 1.5)), mix(4.5, 1.9, Math.min(1, k * 1.5)), Math.atan2(-3.2, -2.6), k < .66); } },
  ] },

  ada: { name: 'What happened to Ada', shots: [
    { len: 6, old: true, text: 'Winter, 1931. The well at Hollow Pine ran dry, and the village was afraid.', cam: k => [mix(-9, -6, k), mix(5, 3.4, k), VILLAGE + 11, 0, 1.4, VILLAGE],
      play: (k, s, a) => { a.villagers(VILLAGE, 0); a.girl(1.9, 0, VILLAGE + 1.4, -2.2); a.lamp(0, 2.6, VILLAGE + 1.6, 1.8); } },
    { len: 6, old: true, text: 'Ada Pine was the smallest. They tied a rope around her and asked her to go down and look for water.', cam: k => [mix(3.6, 2.9, k), 1.5, VILLAGE + mix(4.6, 3.8, k), 1.4, 1, VILLAGE + 1],
      play: (k, s, a) => { a.villagers(VILLAGE, 0); a.girl(1.7, 0, VILLAGE + 1.3, .7); a.lamp(1, 2.4, VILLAGE + 2.4, 1.6); } },
    { len: 6.5, old: true, text: 'She found it. She also found that something was already living there. It asked for her name, and she was polite, so she told it.', cam: k => [.9, mix(.7, .45, k), SHAFT + .85, -.3, mix(.9, 1.5, k), SHAFT - .35],
      play: (k, s, a) => { a.girl(-.3, 0, SHAFT - .35, .9); a.rope(0, k * .2); a.lamp(0, 9, SHAFT, 1.5); a.once('hum', () => Sound.moan()); } },
    { len: 5.5, old: true, text: 'When she called to be pulled up, two voices were calling. Somebody cut the rope.', cam: k => [.75, mix(4.2, 5.6, k), SHAFT + .75, -.3, .6, SHAFT - .35],
      play: (k, s, a) => { a.girl(-.3, 0, SHAFT - .35, .9); a.rope(k < .5 ? 0 : Math.min(10, (k - .5) ** 2 * 60), 0); a.lamp(0, 9, SHAFT, 1.5 * (1 - k * .5)); if (k > .5) a.once('cut', () => { Sound.click(); Sound.place(); }); } },
    { len: 6, old: true, text: 'The last thing she saw was the lanterns, walking away.', cam: k => [0, mix(1.6, 2.2, k), VILLAGE - 4.5, 0, 1.2, VILLAGE + 7],
      play: (k, s, a) => { a.villagers(VILLAGE + 1.5 + k * 9, 1); a.lamp(0, 2, VILLAGE + 3 + k * 9, 1.6 * (1 - k * .6)); if (s % 1.1 < .03) Sound.step(false); } },
    { len: 6.5, text: 'Much later, something climbed out by itself. Light still hurts her. Light is what left her behind.', cam: (k, a) => [a.well.x + mix(5, 3.8, k), 1.7, a.well.z + mix(5, 4, k), a.well.x, 1.5, a.well.z],
      play: (k, s, a) => { a.ghost(a.well.x + .4, a.well.z + 1.6 * Math.min(1, k * 2), .78, Math.min(.95, k * 2), Math.min(0, k * 6 - 2)); a.once('up', () => Sound.moan()); if (k > .8) a.once('see', () => Sound.shriek()); } },
  ] },

  sunrise: { name: 'Ending: Sunrise', shots: [
    { len: 5.5, text: 'The fifth night ends the way the others did. Slowly.', day: k => k * .25, cam: k => [Math.sin(k * .8 - .6) * 7, 2.4, Math.cos(k * .8 - .6) * 7, 0, 1, 0],
      play: (k, s, a) => { a.fire(1.3); a.hero(2.2, 1.4, -2.1); } },
    { len: 6, text: 'She waits between the trees until the light reaches her feet.', day: k => .25 + k * .4, cam: k => [2.2, 1.9, 3.4, -5, 1.5, -5.5],
      play: (k, s, a) => { a.fire(1); a.hero(.6, 2, -2.4); a.ghost(-5.6, -6, .75, .85 * (1 - k)); } },
    { len: 6.5, text: 'Then there are headlights, and a voice calling your name. Somebody came back for you.', day: k => .65 + k * .35, cam: k => [-4.5, 2.3, 5.5, mix(5, 3, k), 1.2, 0],
      play: (k, s, a) => { a.fire(.8); a.hero(1.9, 1.9, mix(-2.1, 1.7, Math.min(1, k * 3))); const x = mix(17, 8.5, Math.min(1, k * 1.3)); a.truck(x, -1, -Math.PI / 2); if (k < .75) a.engine(); if (k > .3) a.once('dawn', () => Sound.dawn()); } },
  ] },

  road: { name: 'Ending: The Road Out', shots: [
    { len: 5, text: 'It takes four tries. Then the engine catches.', day: () => .3, cam: (k, a) => [a.wreck.x + Math.sin(a.wreck.a + .7) * 7, 2, a.wreck.z + Math.cos(a.wreck.a + .7) * 7, a.wreck.x, 1.1, a.wreck.z],
      play: (k, s, a) => { const on = k > .55; a.shake(on ? .03 : s % 1 < .3 ? .05 : 0); a.headlights(a.wreck.x, a.wreck.z, a.wreck.a, on ? 1 : s % 1 < .3 ? .4 : 0); if (on || s % 1 < .3) a.engine(); } },
    { len: 5.5, text: 'The road is still there. You do not slow down.', day: k => .35 + k * .2, cam: k => { const z = ROAD - 45 + k * 52; return [-5.5, 1.6, z + 10, 0, 1.2, z]; },
      play: (k, s, a) => { a.truck(0, ROAD - 45 + k * 52, 0); a.engine(); } },
    { len: 7, text: 'She is standing where you first saw her. She lifts one hand. You will never know what she meant by it.', day: k => .5 + k * .3, cam: k => { const z = ROAD - 12 + k * 40; return [-1.4, 2.7, z + 7, 1.8, 1.4, z - 8]; },
      play: (k, s, a) => { a.truck(0, ROAD - 12 + k * 40, 0); a.ghost(4.6, ROAD - 6, -.5 + k * .4, .9 * (1 - Math.max(0, k - .6) * 2.5)); a.engine(); if (k > .6) a.once('m', () => Sound.moan()); } },
  ] },

  rest: { name: 'Ending: At Rest', shots: [
    { len: 6, text: 'You put down the photograph first, then the locket, then the doll.', cam: (k, a) => [a.graves.x + mix(5, 4, k), 2, a.graves.z + 5.5, a.graves.x, 1.3, a.graves.z + 2],
      play: (k, s, a) => { a.hero(a.graves.x, a.graves.z + 4.2, Math.PI); a.ghost(a.graves.x, a.graves.z + 1.1, 0, .9); a.lamp(a.graves.x, 2.6, a.graves.z + 3, .7); } },
    { len: 6, text: 'The cold goes out of the air. Under all that hair, there was a face.', day: k => k * .15, cam: (k, a) => [a.graves.x + mix(1.2, .8, k), 1.5, a.graves.z + mix(4.6, 3.7, k), a.graves.x, 1.2, a.graves.z + 1],
      play: (k, s, a) => { if (k < .5) a.ghost(a.graves.x, a.graves.z + 1.1, 0, .9 * (1 - k * 2)); if (k > .3) a.girl(a.graves.x, 0, a.graves.z + 1.1, 0); if (k > .3) a.once('dawn', () => Sound.dawn()); a.lamp(a.graves.x, 2.4, a.graves.z + 2.6, .5 + k * 1.6); } },
    { len: 6.5, text: 'Ninety years late, somebody came back for her.', day: k => .15 + k * .65, cam: (k, a) => [a.graves.x - .8, mix(1.7, 2.6, k), a.graves.z + 7, a.graves.x, mix(1.2, 2.6, k), a.graves.z],
      play: (k, s, a) => { a.hero(a.graves.x + 1.2, a.graves.z + 4.4, Math.PI); if (k < .85) a.girl(a.graves.x, k * k * 5, a.graves.z + 1.1 - k * 2, k * 3); a.lamp(a.graves.x, 2 + k * 4, a.graves.z + 1, 2.2 * (1 - k * .7)); } },
  ] },

  hers: { name: 'Ending: One of Hers', shots: [
    { len: 5.5, text: 'The fifth time, you stop running.', cam: k => [mix(-3.4, -2.4, k), 1.8, 14.5, 0, 1.5, mix(12, 11, k)],
      play: (k, s, a) => { a.hero(0, 12.6, Math.PI); a.ghost(0, mix(6.5, 11.4, k), 0, .9); if (s % 1.1 < .03) Sound.heart(); } },
    { len: 6, text: 'It is quiet where she lives. After a while, you forget what you were afraid of.', cam: k => [0, 1.8, mix(17, 15.6, k), 0, 1.6, 10],
      play: (k, s, a) => { a.ghost(-.75, 11, .1, .9); a.ghost2(.75, 11, -.1, Math.min(1, k * 2)); a.once('m', () => Sound.moan()); } },
    { len: 6.5, text: 'Someone new has lit a fire. You should go and say hello.', cam: k => [0, 2.3, mix(12.5, 11.2, k), 0, 1.3, 0],
      play: (k, s, a) => { a.fire(1.5); a.hero(1.6, 1.8, Math.PI + .7); a.ghost(-1.3, mix(8.6, 6.6, k), Math.PI, .9); a.ghost2(1.5, mix(8.6, 6.6, k), Math.PI, 1); if (k > .85) a.once('see', () => Sound.shriek()); } },
  ] },
};
