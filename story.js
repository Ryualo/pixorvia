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

// ═══════════════════════════════════════════════════════════════════════════════
// Why you are aboard, and the first act.
//
// The engineer "stopped telling the office". This is the office. It has a manifest it can't
// explain and one open claim, and it has booked you into the cabin the claim is about. Nothing
// below says what the thing is: that is what the three people above are for.
// ═══════════════════════════════════════════════════════════════════════════════
export const BRIEFING = {
  head: 'HALCYON LINE · CLAIMS OFFICE, SKARHAMN', ref: 'CLAIM 0417/2', subject: 'M/F HALCYON: PASSENGER COUNT DOES NOT AGREE', to: 'THE SURVEYOR, CABIN 0417',
  paras: [
    'The Halcyon sailed on 14 November with 212 passengers. At seven the next morning 212 were signed ashore. She was withdrawn that week and laid up. She has no crew.',
    'Every night since, a passenger manifest has reached this office from her information desk. It is in the purser\'s handwriting. M. Beckett, purser, has not been seen since the crossing. The total is always 212. Underneath, every night, somebody has written 213 and crossed it out.',
    'One claim is still open. The passenger in 0417, carrying a camcorder, was reported missing on the morning of the 15th. The report was made in person, at our counter, by the passenger in 0417.'
  ],
  orders: ['Go aboard. Read the ship\'s own count at the purser\'s terminal, near your cabin.', 'Find out what was reported that night, and by whom.', 'Film anybody you can\'t account for.'],
  foot: 'You have been given the same cabin. The camcorder was found in it. There is a tape in it already. We will be on the radio until seven.'
};

/** The first act, a step at a time. from: who is asking. The office stops asking after the fourth. */
export const STEPS = {
  assignment: { title: 'THE ASSIGNMENT', from: 'office', where: 'PURSER\'S TERMINAL, NEAR YOUR CABIN',
    why: 'The office gets a manifest every night from a purser nobody has seen. The ship keeps a count of her own. Find out if they agree.',
    radio: 'Halcyon survey, this is Skarhamn. You should be outside 0417 by now. There\'s a terminal on the bulkhead near you. Read us the count, would you?' },
  reports: { title: 'THE REPORTS', from: 'office', where: 'LEFT LUGGAGE, AND CLIPBOARDS ON THE BULKHEADS',
    why: 'Passengers complained to the desk that night, and the second engineer wrote up defects. None of it was passed on. Find out what they were complaining about.',
    radio: 'Two hundred and twelve, including you. We hadn\'t put you on the list. All right. People complained to the desk that night, and the engineer wrote things up. None of it reached us. Would you look?' },
  footage: { title: 'THE DECK CAMERA', from: 'office', where: 'SECURITY MONITOR, DECK 4',
    why: 'Every report is about somebody nobody could name, on this deck. There is a camera on this deck. It has been recording since the fourteenth.',
    radio: 'Leave the line open, please. We can hear you walking about. You\'ve stopped? All right. There\'s a camera on that deck, it\'s been running since the fourteenth. See what it has.' },
  encounter: { title: 'SOMEBODY ON DECK FOUR', from: 'office', where: 'SOMEWHERE ON THIS DECK. LISTEN FOR IT',
    why: 'The last frame is stamped tonight. There is somebody in it, and it isn\'t you. Get them on your own tape.',
    radio: 'Read me the date on the last frame again. No. Again, please. That\'s tonight. Don\'t go up to them. Just get them on tape.' },
  pursuit: { title: 'NOT ON ANY LIST', from: 'you', where: 'LEFT LUGGAGE, AND WHEREVER IT HAS BEEN',
    why: 'It isn\'t crew and it isn\'t a passenger, and it knew you were there. The others lived alongside it for a night. Find out what they noticed, before it notices more about you.',
    radio: 'Two hundred and twelve, including you. We hadn\'t put you on the list. All right. People complained to the desk that night, and the engineer wrote things up. None of it reached us. Would you look?',
    after: 'THE OFFICE HAS STOPPED ANSWERING. IT IS STILL TALKING.' }
};
/** The other four acts. alarm: what the ship's own safety system makes of it. */
export const ACTS = {
  1: { title: 'LOST PROPERTY' },
  2: { title: 'TAKING ON WATER', where: 'ENGINE ROOM, DECK 4', alarm: ['BILGE ALARM', 'HIGH LEVEL, DECK 4'], why: 'The carpet is wet from underneath, and it is warm. Something in the engine room is blowing off steam. Shut the stop valves, up on the gallery as well as down below, then start the pumps and see where the water goes.' },
  3: { title: 'NOT ON THE MANIFEST', where: 'WHEREVER IT IS', alarm: ['PASSENGER COUNT', 'TOTAL DOES NOT AGREE'], why: 'The pumps are running and the water is no lower. It is only somewhere else. The one thing you can still prove is that something is aboard. Keep the camera on it.' },
  4: { title: 'EMERGENCY POWER', where: 'EMERGENCY BREAKERS, DECK 4', alarm: ['MAIN SWITCHBOARD', 'LOSS OF SUPPLY'], why: 'The deck is flooding and the lamps are going. The distress beacon runs off the emergency board. Without it, nobody ever sees this tape.' },
  5: { title: 'MAYDAY', where: 'DISTRESS BEACON', alarm: ['DISTRESS BEACON', 'ARMED'], why: 'There is power. Call somebody who isn\'t on this ship. It will hear you doing it.' }
};

/**
 * Things to find in the first act. They are set down as they were found, and what they mean is
 * left to you. raises: the questions they leave you with. Which ones turn up depends on the night.
 */
export const EVIDENCE = {
  'count-a': { kind: 'RECORD', title: 'THE SHIP\'S COUNT', source: 'PURSER\'S TERMINAL', text: 'EMBARKED 212. FIRST SITTING 213. MIDNIGHT 212. ASHORE 212. ABOARD TONIGHT 212. Under the last line, typed in by hand: 0417 INCLUDED, AS USUAL.', raises: ['count', 'usual'] },
  'count-b': { kind: 'RECORD', title: 'THE SHIP\'S COUNT', source: 'PURSER\'S TERMINAL', text: 'EMBARKED 212. FIRST SITTING 213. MIDNIGHT 212. ASHORE 212. ABOARD TONIGHT 212. The last figure was entered at 23:41 tonight, by M. BECKETT. The keys are warm.', raises: ['count', 'hand'] },
  'count-c': { kind: 'RECORD', title: 'THE SHIP\'S COUNT', source: 'PURSER\'S TERMINAL', text: 'EMBARKED 212. FIRST SITTING 213. MIDNIGHT 212. ASHORE 212. ABOARD TONIGHT 212. You press the key for names. It has yours. It has it spelt the way only you spell it.', raises: ['count', 'usual'] },
  'defect-door': { kind: 'REPORT', title: 'DEFECT 31: CABIN DOOR 0409', source: 'H. LINDQVIST, SECOND ENGINEER', text: 'Opens by itself. Closer, hinge and frame checked, nothing wrong with any of them. It doesn\'t swing. The handle goes down first, and then there is a wait, the way you\'d wait if you were listening. No action.', raises: ['doors'] },
  'defect-above': { kind: 'REPORT', title: 'DEFECT 36: NOISE ABOVE CABINS 0410 TO 0422', source: 'H. LINDQVIST, SECOND ENGINEER', text: 'Passengers say somebody is walking about upstairs. There is no upstairs there. There is the pipe run, and that is forty centimetres high. I listened for an hour. Somebody is walking about upstairs.', raises: ['above'] },
  'defect-wet': { kind: 'REPORT', title: 'DEFECT 40: WET CARPET OUTSIDE 0417', source: 'H. LINDQVIST, SECOND ENGINEER', text: 'Same place every morning. Not sea water, not from the showers. Warm. Dries like varnish. Cleaner says it is the shape of somebody sitting with their back to the door. I told her not to be silly, and then I looked.', raises: ['wet'] },
  'defect-tank': { kind: 'REPORT', title: 'DEFECT 44: BALLAST TANK 4', source: 'H. LINDQVIST, SECOND ENGINEER', text: 'Gauge reads full. Pumped dry twice. Gauge changed twice. It is not the gauge.', raises: ['tank'] },
  'defect-linen': { kind: 'REPORT', title: 'DEFECT 47: LINEN STORE, NIGHT SHIFT', source: 'H. LINDQVIST, SECOND ENGINEER', text: 'Not a defect. Steward found one of the crew standing in there with the light off, facing the shelves. Wouldn\'t turn round. Steward asks me to have a word with him. All the crew were at muster. I had just counted them.', raises: ['linen'] },
  'footage-a': { kind: 'RECORDING', title: 'CAMERA 4, 15 NOVEMBER, 03:12', source: 'SECURITY MONITOR', still: 'end', text: 'Somebody stands at the end of the corridor with their back to the camera for forty minutes. People walk past. Nobody looks at them. The tape runs on to its last frame. The last frame is stamped tonight.', raises: ['tonight', 'back'] },
  'footage-b': { kind: 'RECORDING', title: 'CAMERA 4, 15 NOVEMBER, 03:12', source: 'SECURITY MONITOR', still: 'twice', text: 'Somebody comes out of 0417, shuts the door and walks out of the picture. A minute later the same person comes out of 0417, and shuts the door. The tape runs on to its last frame. The last frame is stamped tonight.', raises: ['tonight', 'twice'] },
  'footage-c': { kind: 'RECORDING', title: 'CAMERA 4, 15 NOVEMBER, 03:12', source: 'SECURITY MONITOR', still: 'wall', text: 'An empty corridor, forty minutes of it. Then the far wall gets up and walks away, and the corridor is longer than it was. The tape runs on to its last frame. The last frame is stamped tonight.', raises: ['tonight', 'back'] },
  'sighting-tape': { kind: 'RECORDING', title: 'YOUR OWN TAPE, TONIGHT', source: 'CAMCORDER, 0417', still: 'you', text: 'A person in a passenger\'s coat, standing still. It is a good clear shot. When you play it back they are a little nearer than they were.', raises: ['seen'] },
  'sighting-eyes': { kind: 'STATEMENT', title: 'WHAT YOU SAW, TONIGHT', source: 'NOBODY\'S TAPE', text: 'There was somebody there. You looked straight at them. You had a camera in your hand the whole time and you have written down that you forgot.', raises: ['seen'] }
};
export const QUESTIONS = {
  hand: 'Who is filling in the manifest?', claim: 'How does somebody report themselves missing?', count: 'Two hundred and twelve, or two hundred and thirteen?', usual: 'Why were you already on the list?',
  doors: 'What opens a door hand first, and then listens?', above: 'What can walk about in forty centimetres?', wet: 'What is warm, and dries like varnish?', tank: 'What is in ballast tank 4?', linen: 'If the crew were at muster, who was in the linen store?',
  tonight: 'Who was on this deck tonight, before you were?', back: 'Why did nobody look at it?', twice: 'Which of the two came out of 0417?', seen: 'Did it want to be filmed?',
  taken: 'Who was taken off, so that the number would be right?', engines: 'What has been making the engine noise since ten past nine?', coffee: 'Who went for coffee?', home: 'Which one of them got home?', window: 'If she isn\'t at sea, what is that outside the windows?'
};
/** What a page of somebody's papers leaves you wondering. */
export const PAGE_RAISES = { engineer: ['tank', null, 'doors', 'engines', null], purser: ['count', 'taken', 'hand', 'usual', null], tapes: [null, 'coffee', null, 'home', null] };
export const PEOPLE = {
  office: { name: 'CLAIMS OFFICE, SKARHAMN', note: 'Sent you. On the radio until seven.' },
  purser: { name: 'M. BECKETT, PURSER', note: 'Keeps the passenger list. Not seen since the crossing of 14 November. The list still arrives.' },
  cabin: { name: 'THE PASSENGER IN 0417', note: 'Carrying a camcorder. Reported missing by the passenger in 0417.' },
  engineer: { name: 'H. LINDQVIST, SECOND ENGINEER', note: 'Wrote up the defects. Nobody countersigned them.' },
  it: { name: 'SOMEBODY ON DECK FOUR', note: 'Seen tonight, in a passenger\'s coat. Not on any list you have been shown.' }
};
