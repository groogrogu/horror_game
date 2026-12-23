// The village: who lives there, what they say and what they trade.
// A trade is [what you give, how many, what you get, how many]. Each one can be used STOCK times a day.
const STOCK = 4;
const TRADERS = {
  farmer: { name: 'Farmer', coat: '#7d6a3a', hat: '#c9a94e', trades: [['raw', 5, 'emerald', 1], ['emerald', 1, 'food', 3], ['emerald', 1, 'cooked', 2]],
    lines: ['The pigs go quiet right before she comes.', 'You look hungry. Sit. Pay first, then sit.'] },
  woodcutter: { name: 'Woodcutter', coat: '#6b3b2c', hat: '#3f2a20', trades: [['wood', 10, 'emerald', 1], ['emerald', 1, 'plank', 16], ['emerald', 3, 'axe2', 1]],
    lines: ['Chop by day. She can hear an axe at night.', 'I never cut the trees by the old well.'] },
  miner: { name: 'Miner', coat: '#4c555c', hat: '#d0a23a', trades: [['stone', 12, 'emerald', 1], ['emerald', 1, 'stone', 8], ['emerald', 3, 'pick2', 1]],
    lines: ['Eight blocks down it is solid rock. Good. I like a floor.', 'Something knocks back when I dig. I stopped digging at night.'] },
  shepherd: { name: 'Shepherd', coat: '#8c8f86', hat: '#5f6f58', trades: [['wool', 4, 'emerald', 1], ['emerald', 1, 'wool', 2], ['emerald', 3, 'bed', 1]],
    lines: ['Three wool make a bed. Sleep indoors.', 'My grandmother was one of the four at the well. She never said which.'] },
  smith: { name: 'Blacksmith', coat: '#37302f', hat: '#1f1b1b', trades: [['battery', 3, 'emerald', 1], ['emerald', 3, 'sword2', 1], ['emerald', 8, 'sword3', 1]],
    lines: ['Iron. One good hit and she is gone until later. Until later.', 'I do not make bells any more. She liked the bell.'] },
  peddler: { name: 'Peddler', coat: '#5a3f6b', hat: '#3a2947', trades: [['dirt', 32, 'emerald', 1], ['emerald', 1, 'battery', 2], ['emerald', 1, 'rope', 1]],
    lines: ['Yes, I buy dirt. No, I will not say why.', 'A rope? For the well? Take a light with you.'] },
};
