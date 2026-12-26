// ═══════════════════════════════════════════════════════════════════════════════
// What happened on the Halcyon. Nobody aboard knows all of it.
//
// Three people wrote things down. Every crossing you find the papers of one of them, in order,
// and find four of them in a night and there is another way to end that night besides the radio.
// Which of the four endings is the true one is not settled here.
//
//   engineer   what is in ballast tank 4, and how it learned to be a ship
//   purser     why there is always the right number of passengers
//   tapes      whose holiday this is, and which of the two of you is holding the camera
// ═══════════════════════════════════════════════════════════════════════════════
export const PAPER = {
  engineer: {
    who: 'H. LINDQVIST, SECOND ENGINEER',
    pages: [
      ['LAID UP, SKARHAMN. JANUARY', 'Ballast tank 4 reads full. We pumped it dry in October. I put my hand on the plate and it is warm, and after a while something on the other side put its hand where mine was.'],
      ['LAID UP. FEBRUARY', 'It isn\'t water and it isn\'t oil. Lowered the video camera in on a line. It turned the camera over and looked at the label. The chief says it was the line twisting. Lines don\'t read.'],
      ['LAID UP. MARCH', 'It likes to be warm, it likes the lights on, and it likes being spoken to. It has learned doors. It opens them as we do, hand first. I have stopped telling the office. I think it is lonely, and I think that is worse.'],
      ['SAILED 14 NOVEMBER, 212 ABOARD', 'She was steering before anybody touched the wheel. The engines have been stopped since ten past nine. I am standing next to them. You can still hear them, can\'t you? That\'s it. It does the engines too.'],
      ['NO DATE', 'The pumps don\'t take it off the ship. The pumps feed it round the ship. It has grown up in a tank and it has never once met the sea. If you still have hands: three cocks, below tank 4. Let the real water in.']
    ]
  },
  purser: {
    who: 'M. BECKETT, PURSER',
    pages: [
      ['MANIFEST, FIRST SITTING', 'Two hundred and twelve on the manifest. I counted two hundred and thirteen at dinner. One of them wasn\'t eating. It was watching how.'],
      ['MANIFEST, MIDNIGHT', 'Counted again and it came to two hundred and twelve. I was relieved. I have been ashamed of that ever since. Somebody had been taken off, so that the number would be right.'],
      ['THE BOOK', 'It keeps my book better than I do. I write down a name and a cabin and in the morning there is somebody in the cabin. They\'re very nearly right. It is their hands, mostly.'],
      ['0417', 'The passenger in 0417 has now been aboard four nights running, and we only sail on Thursdays. Same coat, same camera. Every night they ask me what time we arrive. Every night I say seven.'],
      ['THE BOOK, LAST PAGE', 'I know how one person gets off. The name has to be struck out at the information desk, by hand, by whoever it belongs to. It won\'t like the number being wrong. It will come for the book. Write quickly.']
    ]
  },
  tapes: {
    who: 'YOUR OWN HANDWRITING',
    pages: [
      ['LABEL: HOLIDAY TAPE 1', 'Two people on a quay in the rain, laughing. One of them has the camera. It is your voice that says "wave". You can\'t remember who it was that waved.'],
      ['LABEL: HOLIDAY TAPE 2', 'Cabin 0417. Somebody asleep in the lower bunk. The camera watches them for forty minutes. Then whoever is holding it whispers: "I\'ll go for coffee. You stay here."'],
      ['PHOTOCOPY, WATER DAMAGED', 'MISSING. LAST SEEN DECK 4, CARRYING A CAMCORDER. The photograph has been cut out of it with scissors. You hold it up. The hole is the size of a face.'],
      ['A LETTER, NEVER POSTED', 'I got off at seven, like they said we would. I have been home two years. I sleep in our bed. Last week I cut my hand and it closed. I keep thinking of the word coffee. What did I leave on that ship?'],
      ['LABEL: HOLIDAY TAPE 3', 'There is a set in the lounge that still works. On the spine of the tape, in your handwriting, small: "for whichever of us it is".']
    ]
  }
};

/** The other way out, once you have read enough to know there is one. */
export const WAY = {
  radio: { name: 'DISTRESS BEACON', how: 'CALL MAYDAY AT THE DISTRESS BEACON', act: 'MAYDAY, MAYDAY' },
  engineer: { name: 'SEA COCKS', how: 'OR LET THE REAL SEA IN: OPEN THE SEA COCKS', act: 'OPENING THE SEA COCKS' },
  purser: { name: 'INFORMATION DESK', how: 'OR STRIKE YOUR NAME OUT OF THE BOOK AT THE INFORMATION DESK', act: 'STRIKING OUT 0417' },
  tapes: { name: 'TELEVISION', how: 'OR WATCH TAPE 3 ON THE TELEVISION THAT STILL WORKS', act: 'HOLIDAY TAPE 3, PLAYING' }
};

export const ENDING = {
  radio: { title: 'MAYDAY RECEIVED', who: 'CHANNEL 16 // COASTGUARD',
    line: '“Halcyon, this is the coastguard. We have your position. Halcyon, that position is not at sea. Say again: you are not at sea. What can you see out of the window?”',
    text: 'They send a boat. Six people climb aboard with torches and blankets, calling out names. At seven o\'clock the tannoy wishes everybody a good morning. The manifest says two hundred and eighteen.' },
  engineer: { title: 'SHE GOES DOWN', who: 'THE WHOLE SHIP',
    line: '“Cold,” says the tannoy, in everybody\'s voice, one after another, very surprised. “Cold. Cold. What is it? What is that?”',
    text: 'The real sea comes in, green and freezing and not at all interested in you. All down the corridor the walls let go of the shape of walls. You swim up through two hundred and twelve people who are finally allowed to be still. There is a coast. It has lights on it. You had forgotten about birds.' },
  purser: { title: 'STRUCK OUT', who: 'INFORMATION DESK',
    line: '“Two hundred and eleven,” says somebody behind you, and starts counting again from the beginning. “Two hundred and eleven. Two hundred and eleven.”',
    text: 'The gangway is where it always was. Nobody on the quay looks at you, and the man at the barrier can\'t find you on his list, and your key doesn\'t fit your door. A stranger opens it, politely, in your coat. You are off the ship. You are off everything.' },
  tapes: { title: 'HOLIDAY TAPE 3', who: 'HOLIDAY TAPE 3',
    line: 'On the screen somebody is walking through this ship with a torch, filmed from just behind. They stop. They turn round. It is you, and whoever has the camera says, quite kindly: “wave.”',
    text: 'So that is which one you are. The other one came home, and was happy, and never knew why it was afraid of doors. The thing sits down on the carpet beside you to watch the rest. It has seen it before. It always cries at the quay. After a while you put a new tape in, and press record, for the next one.' },
  lost: { title: 'CABIN 0417 IS OCCUPIED', who: '',
    line: '',
    text: 'At seven o\'clock the passengers go ashore, very nearly right. One of them has your coat, and your camera, and your way of laughing. On deck four somebody tears the tape off your suitcase and puts it with the others.' }
};
/** Between one death and the next. */
export const WAKE = ['YOU WAKE IN 0417. THE BED IS WET.', 'YOU WAKE IN 0417. SOMEBODY HAS LAID OUT YOUR COAT.', 'YOU WAKE IN 0417. THE OTHER BUNK IS STILL WARM.', 'YOU WAKE IN 0417. IT HAS TUCKED YOU IN.'];

export const CALLS = [
  ['a dialling tone, which is somebody humming', 'Reception. There\'s a passenger in the corridor outside your cabin. No. No, don\'t open it. It\'s only that they\'ve asked for you by name.'],
  ['rain', 'It\'s me. I got home fine. Listen, this is silly, but did you ever come back with the coffee?'],
  ['a dinner party, a long way off', 'Two hundred and nine, two hundred and ten, two hundred and eleven. Stay on the line, please. Two hundred and twelve.'],
  ['breathing that keeps time with yours', 'It lies down when it\'s tired of being people. Look where you put your feet. If it\'s shining and it\'s bubbling, that isn\'t a leak.'],
  ['static', 'Stand still and switch the light off. It has to hear you walk. I stood still for an hour. I would be standing there now, only I sneezed.'],
  ['your own voice, a second late', 'Hello? Hello. Who is this? Who is this. Oh, it\'s you.'],
  ['an engine, being done by a mouth', 'Second engineer. Stop starting the pumps. Oh, you poor thing. You think they pump it out.'],
  ['a child counting', 'It\'s got used to the torch. It used to be frightened of the torch.'],
  ['nothing at all', 'When she rolls, go downhill. It can\'t. No, that\'s not right, is it. When it\'s standing up it can\'t. When it\'s lying down it loves it.']
];

/* What the tannoy says, act by act. Two or three of each are read out on any one night. */
export const PA = {
  1: ['Good evening and welcome aboard the M/F Halcyon. Our crossing tonight will take seven hours. Cabins are on this deck. We wish you a pleasant night.', 'Would the owner of a grey suitcase please return to deck four.', 'The café is now closed. The café will reopen when we can see land.', 'Passengers in cabins 0401 to 0440 may notice someone at the door. Please let them finish.'],
  2: ['Passengers are reminded that the car deck is closed during the crossing. If you hear your name, please do not answer.', 'Would the passenger who has lost a child please go to the information desk. Would the passenger who has found one please put it back.', 'Please mind the wet floor. Please mind the wet floor. It minds you.'],
  3: ['Would the passenger in cabin 0417 please remain in cabin 0417.', 'We are currently passing through some weather. There are no windows on this side of the ship.', 'Two hundred and twelve. Thank you. Two hundred and twelve. Thank you.'],
  4: ['There is water on deck four. This is normal. Crew, please stop counting the passengers.', 'Good evening. We have now been at sea for seven hours. We have now been at sea for seven hours.', 'If you have been wearing somebody else, please return them to the information desk before we arrive.'],
  5: ['This is the captain. I am speaking to you from the bridge. There has never been a bridge.', 'We will shortly be arriving. We will shortly be arriving. We will shortly be arriving. Please don\'t go.']
};
