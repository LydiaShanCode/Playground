"use strict";

// A small, offline fortune deck. The receipt never needs to send a guest's words anywhere.
function makeFortune(intentions, word = "", variation = 0) {
  const normalize = value => String(value || "").toLowerCase().trim().replace(/\s+/g, " ");
  const lines = (Array.isArray(intentions) ? intentions : [intentions]).map(normalize).filter(Boolean);
  const motto = normalize(word);
  const roll = Math.max(0, Math.trunc(Number(variation) || 0));
  const themes = {
    photo: /\b(photos?|photograph\w*|pictures?|film|camera\w*|polaroids?|portraits?|selfies?|videography|document my|scrapbook\w*)\b/,
    table: /\b(host\w*|dinners?|supper\w*|entertain\w*|potlucks?|brunch\w*|gatherings?|dinner parties)\b/,
    friends: /\b(friend\w*|meet people|meet new|people|community|connections?|connect\w*|social\w*|reconnect\w*|belong\w*|hang out|volunteer\w*|kindness|give back|generosity|neighbors?|neighbours?|invite\w*)\b/,
    family: /\b(family|families|parents?|mom|mum|dad|sisters?|brothers?|grand\w+|kids?|children|daughter|son|call home|loved ones|relatives?|mama|papa|cousins?)\b/,
    food: /\b(cook\w*|bak(?:e|ing)\w*|kitchen|recipes?|meals?|bread|cake\w*|pasta|food|eat\w*|sourdough|chef|baker\w*|nutrition|baking)\b/,
    music: /\b(music\w*|songs?|piano|guitar|violin|jazz|flute|dj|bass|concerts?|gigs?|bands?|sing\w*|choir|instrument\w*|drums?|compose|melod\w*|perform\w*)\b/,
    travel: /\b(travel\w*|trips?|abroad|countries|country|flights?|journey\w*|wander\w*|backpack\w*|vacations?|vacay|passport|road trip|visit|explor\w*|adventure\w*|see the world|new places|solo trip)\b/,
    language: /\b(language\w*|french|spanish|italian|japanese|chinese|mandarin|german|korean|portuguese|english|arabic|vocab\w*|duolingo|fluen\w*)\b/,
    move: /\b(marathon\w*|run\w*|races?|5k|10k|walking|walks?|steps|gym|swim\w*|climb\w*|sport\w*|stretch\w*|lift\w*|exercis\w*|active|fit\w*|work ?out\w*|yoga|pilates|cycl\w*|bik\w*|dance\w*|dancing|mov(?:e|ing) more|strength|strong\w*|tennis|movement|skating|health\w*)\b/,
    outdoors: /\b(outside|outdoors?|nature|parks?|beach\w*|trees?|green\w*|garden\w*|plants?|flowers?|hik\w*|camp\w*|trails?|mountains?|sunshine|sunlight|forest\w*|ocean|sunsets?)\b/,
    books: /\b(read\w*|books?|novels?|library|literature|pages?|poetry|book\w+|libraries)\b/,
    write: /\b(writ\w*|journal\w*|pen ?pal\w*|letters?|blog\w*|newsletter\w*|publish\w*|poems?|diary|memoir\w*|morning pages|essays?|stories)\b/,
    art: /\b(art\w*|draw\w*|paint\w*|illustrat\w*|pottery|ceramic\w*|crochet\w*|knit\w*|sew\w*|craft\w*|creat\w*|sketch\w*|design\w*|mak(?:e|ing) (?:more )?things|build\w*|tinker\w*|side projects?|videos?|content|post\w*|share my|ship\w*)\b/,
    money: /\b(sav(?:e|ing)\w*|money|financ\w*|budget\w*|debt\w*|invest\w*|spend less|spending|pay off|pay down|funds?|frugal\w*|shopping|buy less)\b/,
    career: /\b(career\w*|jobs?|professional\w*|office|promotion\w*|startup\w*|business\w*|company|interview\w*|portfolio\w*|resume|freelanc\w*|clients?|mentor\w*|team\w*|network\w*|leadership|launch\w*|work|entrepreneur\w*)\b/,
    learn: /\b(learn\w*|skills?|lessons?|school|stud\w*|colleg\w*|class\w*|courses?|certificat\w*|degree\w*|cod(?:e|ing)\w*|programming|grades?|graduate\w*|curio\w*|experiments?|try new|growth|grow)\b/,
    home: /\b(move|moving|home|house\w*|apartment\w*|flat|room\w*|places? of my own|relocat\w*|declutter\w*|clean\w*|organiz\w*|organis\w*|tidy\w*|simpl\w*|settle\w*|roots)\b/,
    love: /\b(love|romanc\w*|dates?|dating|relationships?|partner\w*|girlfriend|boyfriend|marri\w*|husband|wife|engaged|wedding|soulmate\w*|heart|intimacy|affection)\b/,
    digital: /\b(phones?|screens?|screen ?time|scroll\w*|doomscroll\w*|social media|disconnect\w*|unplug\w*|log off|offline|less online|internet|instagram|tiktok|digital|notifications?)\b/,
    rest: /\b(sleep\w*|bed\w*|rest\w*|peace\w*|quiet\w*|calm\w*|slow\w*|reflect\w*|ease|soft\w*|boundaries|balance\w*|stress\w*|worry\w*|relax\w*|meditat\w*|mental|patien\w*|mindful\w*|breathe|presence|present|stillness|self care|healing|gentle\w*|anxiety|self love|be kinder|less busy)\b/,
    bold: /\b(brav\w*|courage\w*|confiden\w*|risk\w*|bold\w*|scary|fear\w*|spontan\w*|daring|dare|say yes|speak up|take chances|comfort zone|independen\w*|freedom|trust\w*|reinvent\w*|new beginnings|start over|change|show up)\b/,
    rhythm: /\b(routine\w*|consistent\w*|consistency|discipline\w*|focus\w*|every day|daily|practice\w*|habits?|goals?|procrastinat\w*|finish\w*|wake\w*|earlier|early|commit\w*|plan\w*|determination|stick to|productiv\w*|progress)\b/,
    joy: /\b(joy\w*|fun|laugh\w*|smil\w*|happy|happiness|play\w*|grateful\w*|gratitude|delight\w*|celebrate\w*|lightness|wonder|appreciat\w*|enjoy\w*|positiv\w*|hope\w*)\b/
  };

  // Each row pairs a brief, readable lead with a second thought for the portrait.
  // TODO for Lydia: Add a two-theme fortune about the things you'd like to do together.
  const deck = [
    ["photo table", "Your table will grow by one.", "A stranger at your next dinner will be in all your favorite photographs by December."],
    ["photo friends", "Keep the blurry one.", "The friend who made you laugh halfway through the picture will be around for years."],
    ["photo travel", "The last frame is the lucky one.", "Save it for the trip home. Someone on the platform will turn just as the light changes."],
    ["photo family", "You'll catch a family resemblance.", "In an unposed photo, two generations will be laughing with the very same smile."],
    ["music table", "Save a seat for the encore.", "After the last plate is cleared, someone will start a song the whole table knows."],
    ["table friends", "Set out the mismatched chairs.", "One night the dishes will outnumber the seats, and no one will want to go home."],
    ["table food", "Make a little extra.", "Someone will come back for seconds and stay to tell you a story until midnight."],
    ["food family", "A recipe will come home to you.", "The missing ingredient will turn up in the middle of a long phone call."],
    ["food friends", "Your kitchen will get a nickname.", "One recipe will bring the same crowd back so often that everyone learns where the mugs go."],
    ["music friends", "A duet is in the cards.", "Someone who knows the second verse will sit down beside you this spring."],
    ["music travel", "A song will get you directions.", "Follow the sound through an open window. The best stop on this trip is off the map."],
    ["music art", "Two unfinished things will fit.", "A tune you saved months ago will give a half-finished project its last little detail."],
    ["travel language", "You'll get more than directions.", "A question in a new language will earn you a hand-drawn map and an invitation to lunch."],
    ["travel money", "A small jar holds a whole city.", "Each time you put something aside, a street you've never walked comes a little closer."],
    ["travel friends", "Someone will save you a seat.", "An ordinary ride between two places will be the start of a very long friendship."],
    ["books write", "A margin will be your first page.", "A note you scribble beside someone else's sentence will grow into a story of your own."],
    ["books friends", "Lend out your favorite book.", "It will come back with a note between the pages and a standing invitation for tea."],
    ["digital rest", "You'll get a whole hour back.", "One quiet morning, the first thing you reach for will be the curtains."],
    ["move outdoors", "The long way will become yours.", "You'll know the route by the first crocuses, the summer shade and the last red leaf."],
    ["move friends", "You'll find your pace together.", "A familiar face along your route will go from a nod to a name to a weekly plan."],
    ["home friends", "Buy one more mug.", "Someone who visits for the first time this winter will have a favorite cup by summer."],
    ["career art", "Let them see the rough draft.", "A small project you almost left out will be the first thing someone asks about."],
    ["career learn", "An old question will open a door.", "By autumn you'll be showing a newcomer the very thing you were afraid to ask about."],
    ["love bold", "Go ahead and ask.", "The person across the table has been rehearsing the very same question."],
    ["rest outdoors", "A little shade is waiting.", "A tree you pass every day will become the place you go to hear yourself think."],

    ["photo", "Keep an eye on the window.", "The best light of the year will fall across an ordinary room you know by heart."],
    ["photo", "Save room for one more picture.", "Just after everyone stops posing, the face you came to remember will appear."],
    ["photo", "Your luck is in the background.", "Months from now you'll spot the beginning of a good story at the edge of a photograph."],
    ["table", "Leave the evening open.", "A dinner that starts at seven will become one you measure in melted candles."],
    ["table", "An extra chair will find its way.", "By the end of the year, someone new will be setting the table without asking."],
    ["friends", "An old invitation is still good.", "A message you thought you'd left too late will turn into a very long lunch."],
    ["friends", "A small hello will keep growing.", "By summer there will be a place where someone starts waving before you walk in."],
    ["friends", "You'll be a regular somewhere.", "First they'll remember your order. Then they'll notice when you've been away."],
    ["family", "Ask about the old photograph.", "A story you've never heard will explain a small habit you've had your whole life."],
    ["family", "A familiar voice has news.", "One ordinary call will give you a story you'll still be telling at the next reunion."],
    ["food", "A happy accident will need a name.", "The dish you make with whatever is left in the fridge will be requested again."],
    ["food", "Save the stained recipe card.", "The note you pencil in the margin will become the part everyone swears by."],
    ["music", "A new sound will follow you home.", "A rhythm you hear on the way to somewhere else will find its way into your hands."],
    ["music", "Leave the door a little open.", "One evening as you practice, an unexpected voice will join in from the next room."],
    ["travel", "A detour will be worth framing.", "One wrong turn will take you to the little street you tell everyone to visit."],
    ["travel", "You'll recognize a place at once.", "Far from home you'll find a corner where you know exactly how to spend a whole day."],
    ["language", "Your first joke will land.", "One day you'll be laughing before you remember to translate the words in your head."],
    ["language", "A few words will go a long way.", "A greeting you practice in the mirror will someday start an hour of conversation."],
    ["move", "You'll surprise yourself in June.", "Something that once took your full attention will feel easy enough to do while talking."],
    ["move", "Your shoes will have a good year.", "By fall the most worn pair will hold the most stories you'd gladly live again."],
    ["outdoors", "A familiar path has a secret.", "Return after the rain. Something small and bright will be growing where you least expect it."],
    ["outdoors", "The light will tell you the hour.", "A favorite tree will show you the season is changing a little before the calendar does."],
    ["books", "Page seventeen has good news.", "A book you nearly put back will have words for something you've felt for years."],
    ["books", "Follow the borrowed bookmark.", "The last reader's place will lead you to a passage you'll want to keep."],
    ["write", "Keep the first sentence.", "A line you write on the back of a receipt will outlast the notebook you put it in."],
    ["write", "Your old notes have a surprise.", "A page you filled on an ordinary Tuesday will contain the opening to your next chapter."],
    ["art", "Your hands will know first.", "An odd detail you almost fix will become the thing people recognize as yours."],
    ["art", "Keep the scraps.", "Two ideas from different months will fit together on the same rainy afternoon."],
    ["art", "There's luck in the first draft.", "Something you make just to see what happens will find its way onto someone's wall."],
    ["money", "A little room will open up.", "One careful choice today will give a future version of you a very welcome option."],
    ["money", "You'll find a new kind of plenty.", "A day that costs almost nothing will be one you talk about all year."],
    ["career", "Your name will travel.", "Someone who saw you do a small thing well will remember it in a room you haven't entered."],
    ["career", "A question will change the room.", "Something you ask at the end of a meeting will be the start of a much better one."],
    ["learn", "You'll be the one explaining it.", "One day you'll draw a little diagram on a napkin and watch someone else light up."],
    ["learn", "A loose thread will lead you on.", "The question you ask just for fun will turn into your favorite thing to study."],
    ["home", "The light will show you where.", "A patch of afternoon sun will tell you exactly where your favorite chair belongs."],
    ["home", "Make room on one small shelf.", "By December it will hold something that reminds you of the day you felt at home."],
    ["love", "An ordinary day will get a name.", "A little errand will turn into a date, then a tradition only two people understand."],
    ["love", "Someone will notice the details.", "A wish you mention once in passing will come back to you, carefully wrapped."],
    ["digital", "Look up at the next red light.", "You'll catch a tiny scene on your own street that will stay with you for days."],
    ["digital", "Your hands will remember.", "In the time between messages you'll pick up something you used to love making."],
    ["rest", "An empty square is good luck.", "The day you leave blank on the calendar will be the one you wish you could repeat."],
    ["rest", "The tide will leave you a gift.", "When the noise recedes, a small wish you nearly forgot will still be there."],
    ["bold", "You'll go first this time.", "Before the year is out, someone will thank you for being the first to raise a hand."],
    ["bold", "A small yes will echo.", "An invitation you nearly turn down will give you a story you tell for years."],
    ["rhythm", "The quiet days will add up.", "Look back in September. Your small daily marks will have drawn a path across the year."],
    ["rhythm", "One day you'll forget to count.", "A habit you had to write down in January will feel as natural as turning a key."],
    ["joy", "You'll collect a new inside joke.", "A tiny mishap will give you and a friend a word that makes you laugh all year."],
    ["joy", "You'll hear your laugh again.", "Someone will catch it in the background of a video you'll play more than once."],

    ["", "A small coincidence will repeat.", "The second time you hear the same name in one week, follow the thread."],
    ["", "Keep the ticket stub.", "A place you visit on a whim will become the first stop when someone comes to town."],
    ["", "Something good will arrive early.", "You'll be the first one there, just in time for a conversation you would have missed."],
    ["", "A lost thing will turn up.", "In the pocket of an old coat you'll find a reminder of what you wanted to try."],
    ["", "An ordinary Tuesday will matter.", "A five-minute conversation will change what you write on next year's receipt."],
    ["", "A door will open twice.", "Something you thought you missed will come around again, this time at the right hour."]
  ];

  // Keep the same portrait, preview, download and print in sync until someone asks to redraw.
  let seed = 2166136261;
  for (const char of [...lines, motto].join("\n")) {
    seed = Math.imul(seed ^ char.codePointAt(0), 16777619) >>> 0;
  }
  const matches = new Map();
  for (const [topic, pattern] of Object.entries(themes)) {
    const score = lines.filter(line => pattern.test(line)).length * 2 + Number(pattern.test(motto));
    if (score) matches.set(topic, score);
  }
  // Choose a single theme before shuffling so a new fortune preserves the year word.
  const words = {
    photo:"Perspective", table:"Gathering", friends:"Connection", family:"Belonging",
    food:"Nourish", music:"Harmony", travel:"Adventure", language:"Discovery",
    move:"Momentum", outdoors:"Explore", books:"Wonder", write:"Voice", art:"Create",
    money:"Security", career:"Ambition", learn:"Curiosity", home:"Roots", love:"Tenderness",
    digital:"Presence", rest:"Ease", bold:"Courage", rhythm:"Consistency", joy:"Delight"
  };
  const best = Math.max(0, ...matches.values());
  const topics = [...matches.keys()].filter(key => matches.get(key) === best);
  const yearWord = topics.length ? words[topics[seed % topics.length]]
    : ["Growth", "Possibility", "Intention", "Renewal"][seed % 4];
  const cards = deck.map(([tags, lead, body]) => {
    const keys = tags ? tags.split(" ") : [];
    const score = keys.every(key => matches.has(key))
      ? keys.reduce((sum, key) => sum + matches.get(key), keys.length * 20)
      : -1;
    return { lead, body, score };
  }).filter(card => matches.size ? card.score > 0 : card.score === 0);
  cards.sort((a, b) => b.score - a.score);
  const offset = cards[0].score > 40 ? 0 : seed % cards.filter(card => card.score === cards[0].score).length;
  const { lead, body } = cards[(offset + roll) % cards.length];
  const pool = Array.from({length: 49}, (_, i) => String(i + 1).padStart(2, "0"));
  const numbers = [];
  seed ^= Math.imul(roll, 0x9e3779b9);
  while (numbers.length < 6) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    numbers.push(pool.splice(seed % pool.length, 1)[0]);
  }
  return { lead, body, yearWord, numbers: numbers.sort() };
}
