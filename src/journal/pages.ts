// What the field journal has pages for, and what it says there. Each has a sketch of the same name in sketches.ts, and
// something that can be photographed in subjects.ts.

import { FIND_TITLES, type FindName } from '../world/finds.ts';
import { SKY_TITLES, type SkyName } from '../world/skyPlan.ts';

/** Two chapters fill in another way than with pictures: the carvings by being seen (carvingBook.ts), and the song by singing (songbook.ts). */
export type Chapter = 'animals' | 'habits' | 'plants' | 'guests' | 'places' | 'deep' | 'crown' | 'rocks' | 'sky' | 'secrets' | 'carvings' | 'song';
export interface Page {
  readonly name: string;
  readonly chapter: Chapter;
  readonly title: string;
  /** Once there is a picture. */
  readonly text: string;
  /** Before that: where to look, without saying what it is called. */
  readonly hint: string;
}

export const CHAPTERS: readonly { readonly name: Chapter; readonly title: string }[] = [
  { name: 'animals', title: 'Animals' }, { name: 'habits', title: 'Habits' }, { name: 'plants', title: 'Plants' }, { name: 'guests', title: 'Guests' }, { name: 'places', title: 'Places' }, { name: 'deep', title: 'Deep' }, { name: 'crown', title: 'Crown' }, { name: 'rocks', title: 'Rocks' }, { name: 'sky', title: 'Sky' }, { name: 'secrets', title: 'Secrets' }, { name: 'carvings', title: 'Carvings' }, { name: 'song', title: 'Song' },
];

const page = (chapter: Chapter) => (name: string, title: string, text: string, hint: string): Page => ({ name, chapter, title, text, hint });
const animal = page('animals'), habit = page('habits'), plant = page('plants'), guest = page('guests'), place = page('places'), deep = page('deep'), high = page('crown'), sky = page('sky');
const rock = (name: SkyName, text: string, hint: string): Page => page('rocks')(`rock-${name}`, SKY_TITLES[name], text, hint);
const secret = (name: FindName, text: string, hint: string): Page => page('secrets')(`find-${name}`, FIND_TITLES[name], text, hint);

export const PAGES: readonly Page[] = [
  animal('moth', 'Six-winged moth', 'By day the flocks drift over water and flowers. After dark they gather around the trees. Every one of them steers by its neighbours, so a flock turns as if it were a single thought.', 'Small wings in a loose cloud, over water by day and around the trees at night. Keep still and they come closer than you can go to them.'),
  animal('grazer', 'Moss-backed grazer', 'Two of them wander the terraces. So much moss grows on their backs that small mushrooms have settled in it. They step aside for anyone in a hurry, and hardly look up for someone who isn\'t.', 'Something large and slow walks the terraces, with a meadow on its back. It doesn\'t like haste.'),
  animal('young', 'The young grazer', 'Never far from its mother, and far more curious than she is. It comes to look at people who sit still, and it remembers those who hum.', 'Where the large ones graze, a small one is never far. Sit down, and let it make up its mind.'),
  animal('fish', 'Ribbon fish', 'Long as an arm and thin as a leaf. They rise to every ring on the water, to see who has touched it, and now and then one leaps from pool to pool.', 'A ripple moves through the warm pool against the stream. Touch the water, and wait.'),
  animal('strider', 'Mist-strider', 'It wades through the ponds of the Lowfen on four legs like reeds, as carefully as if the water were asleep. Hum, and one of them calls back.', 'In the wetland below the falls, some of the reeds have orange knees. They walk.'),
  animal('snail', 'Lamp snail', 'It grazes on whatever is damp, and climbs trunks at a speed all its own. After dark its shell is a lamp.', 'A small light climbs a trunk in the Lowfen, so slowly that it could be a star.'),
  animal('ray', 'Sky ray', 'They circle on the wind above the Windmoor, one behind the other, and seldom need to beat their wings.', 'Look up on the high heath. Those are not clouds.'),
  animal('tumbler', 'Tumbler', 'All ears, feet and fluff. When something startles it, it curls up and lets the wind roll it away.', 'Something round rolls over the heath of the Windmoor, and then stands up.'),
  animal('great', 'The great sky ray', 'It circles far out around the floating garden, and knows the way around the whole canyon. It comes to the edge for those who are still, or who hum, and lets them ride.', 'From the garden in the sky, a wide shadow can be seen far out over the canyon. It is not a cloud, and it has noticed you.'),

  habit('asleep', 'The family asleep', 'Every evening they come back to the same tree, and lie down so close together that the moss on their backs looks like one meadow. The smallest lies in the middle.', 'The large ones of the terraces share one bed. Go with them when it gets dark, or look for them below the trees at night.'),
  habit('drinking', 'The first drink', 'They wake one after another and stretch, and then they walk down to the water. One drinks while another looks up. Rings run out over the pool, and the ribbon fish come to see who it was.', 'Early in the day, someone heavy bends down to the warm pool, very carefully.'),
  habit('sheltered', 'Under the leaves', 'When it rains they stand below the nearest crown and listen to it. There is room for one more, and nobody minds if you come in as well.', 'Even a back full of moss gets wet enough at some point. Look below the trees while it rains.'),
  habit('shaking', 'Shaken dry', 'It begins at the head and ends at the tail. For a moment the whole meadow flies, and then it lies where it was before, only greener.', 'After a shower somebody has a lot of water to get rid of. Stay near, and be quick for once.'),
  habit('tucked', 'Asleep on three legs', 'At night the mist-striders stand in shallow water, with the bill in their plumes and one leg drawn up. In the morning it is another leg. Nobody has ever seen one fall over.', 'After dark some of the reeds in the Lowfen have no head, and one foot too few.'),
  habit('nose', 'A visitor on the nose', 'It came down in a long curve, folded its six wings, and stayed. The sleeper has noticed nothing yet. In its dream it probably smells of flowers.', 'Sit with those who sleep, and wait. Someone very light is looking for a warm place to land.'),

  plant('fantree', 'Fan tree', 'The tree of the terraces. Its pleated leaves let half of the light through, and turn a little with every wind. Touch one at night, and light climbs from the roots to the crown.', 'Most of the shade on the terraces comes from the same kind of tree. Its leaves are folded like paper.'),
  plant('lantern', 'Lantern tree', 'It stands in the ponds of the Lowfen on roots like stilts, under a cap that drips light. All of them seem to be one family: wake one, and the others wake too.', 'In the wetland below the falls, umbrellas grow out of the water.'),
  plant('sail', 'Sail tree', 'All its leaves are on the side away from the wind, stretched like canvas, and they hum when it blows. Touch the trunk, and a gust comes to see what it was.', 'On the high heath the trees have put up sails. They seem ready to leave.'),
  plant('globe', 'Drift-globe', 'A ball of tiny blossoms on a stalk taller than you are. The wind takes its seeds, and so can a quick hand.', 'Pale balls sway on tall stalks over the heath. Touch one in a good wind.'),
  plant('bell', 'Bell flower', 'It opens when someone hums to it, and each has a note of its own. A whole slope of them makes a chord.', 'Blossoms that hang their heads, low above the ground of the terraces. They like to be sung to.'),
  plant('fern', 'Fan fern', 'It folds when a foot comes close and opens again once the visitor has gone. Where a row of them is folded, someone has just passed.', 'It grows almost everywhere on the terraces, and it pulls in its leaves when you walk by.'),
  plant('reed', 'Reed', 'It stands with its feet in the water along streams and pools. At night the blades glow from within, and the water glows with them.', 'Look where the water is shallow. Tall blades, close together.'),
  plant('cushion', 'Cushion moss', 'The heath keeps low and round, so that the wind has nothing to hold on to. In the shelter of each cushion are flowers no larger than a fingertip.', 'Green stones lie all over the high heath. Look closer: stones don\'t flower.'),
  plant('rush', 'Bead rush', 'Every stalk carries a single bead. It is hollow, and shines at night like a drop that never falls.', 'Thin stalks at the edge of the Lowfen, each with something small and pale at its tip.'),

  guest('trace', 'First traces', 'Dust from many wings, a silver trail, tufts of down, or small footprints. Whoever it was came while nobody was looking, and means to come again.', 'Plant several of a kind close together, give them time, and then look at the ground between them.'),
  guest('cocoons', 'Cocoons', 'Thin stalks bend over beside the bell flowers, with a sleeper in silk at the end of each. At night they glow, brighter and fainter, as if they were breathing.', 'At least three bell flowers of your own, close together. Somebody with six wings likes to stay there.'),
  guest('pearls', 'Glass pearls', 'The lamp snail lays them in a coil on the ground, and there is a spark in every one. Each lamp in the Lowfen must have begun as small as this.', 'Three reeds or rushes, planted beside the water. Somebody slow will find them, sooner or later.'),
  guest('bowl', 'A bowl of down', 'The tumbler has plaited it from straw and lined it with its own down. It comes home at night, curls up, and fits exactly.', 'Three drift-globes of your own, not too far apart. Somebody round likes to sleep below them.'),
  guest('bloomtail', 'Bloomtail', 'It lives only where many different plants stand together. When it is startled it curls up under its own blossom, and is one of them. To its friends it brings seeds.', 'It comes only to gardens in which five different plants stand together, and it looks like the sixth.'),
  guest('leafhouse', 'The house of leaves', 'Put together leaf by leaf, with a door just wide enough. When somebody is asleep inside, a blossom looks out of the roof.', 'The shyest guest of all builds last. Be a good neighbour, and don\'t run.'),

  place('at-tree', 'The great fan tree', 'The oldest thing in the canyon. Its roots go down through the rock into a hall that few have seen, and at night light runs through it from the ground to the last leaf.', 'You can see it from almost everywhere on the terraces, and it can see you.'),
  place('at-bridge', 'The bridge of roots', 'Living roots have grown across a deep drop, for many years, until they found the other side. It is steadier than it looks.', 'The rocks in the sky are not all out of reach. One of them has put down a root.'),
  place('at-garden', 'The garden in the sky', 'A meadow, a grove and a spring on a rock that floats. Nobody knows what holds it up. The spring falls over the edge and all the way down into the warm pool.', 'Follow the root until there is grass under your feet again.'),
  place('at-foot', 'Where the spring comes down', 'The thinnest of the falls has the longest way. It begins in a garden in the sky, and lands here as little more than a breath.', 'Three falls feed the warm pool. Stand by the thinnest one, and look up.'),
  place('at-elder', 'The elder of the Lowfen', 'The mother of all lantern trees. Its roots stand in the largest pond of the Lowfen, and its light reaches every other tree there.', 'One of the umbrellas in the wetland is more than twice as tall as the others.'),
  place('at-pads', 'The great pads', 'A row of leaves strong enough to walk on, from shore to shore. Each has its own note. The scale goes up, if you walk the right way.', 'There is a dry way over the largest pond. Somebody has laid out leaves.'),
  place('at-stones', 'The singing stones', 'A ring of standing stones on the Windmoor. Each has a note, and together they have a song. Touch them one after the other, or hum, and they remember it.', 'On the heath, tall stones stand together in a ring, as if they had just stopped talking.'),
  place('at-cave', 'The cave of echoes', 'Below the roots of the great tree, behind falling water, crystals keep every sound a little longer than it lasts. They are fond of songs.', 'One of the waterfalls is hiding something. Go and get wet.'),
  place('at-tarn', 'The tarn on the Windmoor', 'A round, dark water on the highest ground. When the wind rests, the planet lies in it.', 'The highest water of the canyon is not a waterfall. It lies quite still on the heath.'),

  deep('at-deep', 'The singing deep', 'A hall below the elder of the Lowfen, with its roots for a ceiling. Whatever sounds there is heard everywhere. Hum once, and count how many voices answer.', 'Two ponds of the wetland are much deeper than the others. Wade to the middle of one, and slip under.'),
  deep('at-blue', 'The wide blue', 'Behind the hall the walls move apart, until there is only water. Light comes from somewhere above and gets lost on its way down. You are not alone here, even if it looks like it.', 'From the hall of roots the way leads on, to where no wall can be seen any more.'),
  deep('whale', 'Moonwhale', 'It lives alone in the wide blue, and one feels its voice before one hears it. A pale moon shines behind each of its eyes. It comes to those who are quiet, and answers those who hum.', 'Hum where the water is widest and darkest, and wait. The answer takes a moment, and it is very low.'),
  deep('drifter', 'Drifting lantern', 'It swims by closing its bell, and rests between one beat and the next. After a hum all of them beat together for a while, like a single heart.', 'Soft lights float through the halls below the ponds. They are never in a hurry.'),
  deep('glint', 'Glints', 'More than a hundred of them, none longer than a hand. They part around anyone who swims through, and close up again behind. Around someone who is still, they turn in a ring.', 'Where daylight falls into the deepest pond, something silver flashes and is gone. Hold still, and it comes back.'),
  deep('waterbell', 'Water bell', 'A drop of light under glass, on a stalk that gives way to every current. Some of them know the notes of the old songs. Touch one, or hum to all of them at once.', 'Below the ponds, small lamps stand on thin stalks. Each is under a cover of glass, and it rings.'),
  deep('anemone', 'Deep anemone', 'It holds out its arms for whatever the water brings, and closes them before anyone who is in a hurry. When it hears a hum, it opens wide.', 'Something on the ground below the ponds looks like a flower, until you swim past too fast.'),
  deep('shelf', 'Moon shelves', 'They grow out of the walls one above the other, the largest at the bottom. Rings of light wander outward over them, as slowly as they have grown.', 'On the rock walls under water there are small glowing roofs. Nobody seems to live below them.'),
  deep('weed', 'Ribbon weed', 'Green ribbons, some of them taller than two people, with their feet in the sand. They lean the way the water goes, and make room for those who swim through. In the dark, light climbs along their edges.', 'There is a forest below the water too. It has no trunks, and it never stands still.'),

  high('at-crown', 'Above the leaves', 'A landing of broad leaves, higher than the last twig. From here the canyon is a green bowl with water at the bottom. The wind comes by up here first, and only then goes down to everyone else.', 'The oldest tree of the canyon has grown a way up around its trunk. Follow it until nothing grows above your head any more.'),
  high('step', 'Stair leaf', 'It grows only on the great fan tree, on young branches that wind around each other all the way up into the crown. Each gives a little under a foot, lights up, and rings. Whoever climbs plays a scale without meaning to.', 'Beside the roots of the great tree, young branches wind around each other, with a leaf here and a leaf there. They carry more than you would think.'),
  high('parasol', 'Parasol leaf', 'It stands at the very top and pulls at its own stalk. Whoever takes it along is carried wherever they look, and always set down softly. Hum, and it rises. Another one soon grows in its place.', 'At the top of the great tree stand a few leaves that would rather be somewhere else. Take one of them by the hand.'),
  high('sailkin', 'Sailkin', 'It sits on the rim of a leaf until it feels like being somewhere else. Then it spreads out between its paws, and sails. It is glad of company in the air, and turns over for those who hum.', 'Two long ears look over the rim of a leaf, high up in the great tree. If you ever fly past, they won\'t stay behind.'),
  high('noddling', 'Noddling', 'Six of them share one bough, and all day long each is asleep on the shoulder of the next. Hum, and they answer one after the other, and the last is always a little late. At night they sing without being asked.', 'Halfway up the great tree and a little further, you can sit down beside somebody round. Beside several, in fact.'),

  page('rocks')('at-rock', 'Where nobody walks', 'No root and no bridge leads here. The moss has never felt a foot, and is as deep as a bed. The rocks nearby look close enough for one more leap, and the canyon below is as quiet as a picture of itself.', 'Most of the rocks in the sky have no root, no path and no bridge. The wind goes there every day. It might take you along.'),
  rock('harp', 'Two boughs have grown together, and eleven strings of light hang between them. The wind plays whenever it feels like it. Walk along it, and you play as well. Hum, and it runs through all its strings to find your note.', 'On breezy evenings somebody up there seems to practise scales. Nobody sits at the instrument.'),
  rock('nest', 'Woven from straw, with down inside. Three young sailkins look over its edge, and practise falling slowly. One of the old ones drops by now and then, and pretends not to be worried.', 'Somebody has to teach the small ones how to sail. Their school lies higher than the tops of the trees.'),
  rock('pool', 'The water is not deep, but the stars in it are, and they shine at noon as well. It carries everyone who walks on it, and each step leaves a ring. Touch it, and some of them join hands and become a picture.', 'On the largest of the rocks lies a piece of the night that did not leave in the morning.'),
  rock('lily', 'Their leaves hold on to the rock, and their flowers hold on to nothing. They hang in the air on thin threads and glow from within. They have never grown anywhere else, but a seed would not mind moving.', 'On the highest rock of all, something flowers without leaning on the ground.'),
  rock('sleepers', 'Its leaves have wings. They hang below the twigs, fast asleep. Hum, and the whole crown takes off and circles above the bare boughs, like a fire that does not burn. Then each of them goes home to its own twig.', 'A small tree on one of the rocks loses all its leaves when it hears a song, and gets them back.'),
  rock('seat', 'Moss with a back to lean on, and a view of everything. Sit there until you are quite still. Then clouds rise out of the canyon, up to just below your feet, and stay for as long as you do.', 'The smallest of the rocks is just large enough for one person who has time.'),
  rock('cups', 'Seven cups wind around a stalk, each a little lower than the last. They gather what the air gives them. Tip the one at the top, and it pours into the next, and so on down to the moss. In the rain they do it by themselves.', 'Water comes down up there as well, in very small steps. It rings.'),
  rock('vent', 'Warm air comes out of it, slowly, as from someone who sleeps. Hum, and the next breath is a deep one. Whoever stands on it then, with a parasol leaf in hand, is lifted higher than by any other wind.', 'Above one of the rocks the air trembles, as it does over something warm. Listen to it before you step on it.'),

  sky('planet', 'The ringed planet', 'It never rises and never sets. It hangs over the same end of the canyon, day and night, and the light on its face is the only clock it needs.', 'You can hardly miss it. It is the largest thing in the sky.'),
  sky('rain', 'Soft rain', 'It comes without wind and leaves without noise. The ground turns dark, mist stands up from the water, and everything smells of green.', 'It comes by itself, and it can be called.'),
  sky('rainbow', 'After the rain', 'A bow of every colour stands over the wet canyon, with a fainter one above it. It has no weight, and nobody has ever found its feet. The snails come out at the same time, but not to look at it.', 'When a shower ends, turn your back to the light before the air is dry again.'),
  sky('mist', 'Morning mist', 'It climbs out of the ponds before the sun is up, and fills the canyon until only crowns and floating rocks look out of it. A voice makes room in it for a while.', 'Some mornings the ground is missing. Be there early.'),
  sky('wind', 'The seed wind', 'A warm wind runs over the meadows in long waves, and everything that has seeds lets go of them. What sails past here may have grown at the other end of the canyon.', 'On some afternoons the grass lies down in waves. Look at what is in the air then.'),
  sky('storm', 'The storm beyond the walls', 'It never comes any closer. Light swells in its clouds and fades again, as slowly as breath, and the thunder takes its time. The trees seem to know it. They answer.', 'Some nights, there is light on the horizon where no light should be.'),
  sky('eclipse', 'Night at noon', 'For a minute the planet hides the sun. The forest takes it for night: the plants light up, and the moths go to their trees. Then the light returns, and nobody talks about it.', 'There are days when noon is the darkest hour. Watch the sun come close to the planet.'),
  sky('stars', 'Falling stars', 'They all come from the same place in the sky, slowly, a few at a time, and each one can be heard. The pools show them too.', 'On some nights the sky lets go of a few things. Look up, late in the evening.'),
  sky('bloom', 'The night of open flowers', 'Once in a while, late in the evening, everything that can flower does, all at once. Seeds of light rise from the grass until morning.', 'Some nights, the flowers don\'t wait to be sung to.'),

  secret('moths', 'They lie below the moss, wing over wing, and keep each other warm. Hum, and they rise, turn a few times above your head, and lie down again as if nothing had happened.', 'Not every moth belongs to a flock. A small friend knows where some of them sleep.'),
  secret('grove', 'Its trees are fully grown, and the tallest is as high as a hand. Light runs through them from the root to the crown, as it does in the great ones. It only has less far to go.', 'On the terraces there is a forest that you could step over without noticing. It takes someone with their nose close to the ground.'),
  secret('star', 'It came down so long ago that moss has grown over it. When it wakes it becomes light again, and lifts itself off the ground a little, as if it remembered the way.', 'Not every falling star burns up. Something that is no stone lies below the moss of the terraces.'),
  secret('flower', 'It stays closed for anyone who comes alone. When two friends stand beside it, and neither is in a hurry, it opens for both.', 'There is a bud that nobody has ever seen open. Perhaps nobody has ever come with a friend.'),
  secret('bed', 'Straw, old down, and a hollow in the shape of somebody large. Those who sit down in it for a while can hear who it was: far away, they answer.', 'The moss-backed grazers have not always slept on the terraces. The young one has heard about it.'),
  secret('print', 'Rain has filled it, and small plants grow around its edge. Whoever it was walked through the Lowfen a very long time ago. No one who lives here now has feet like that.', 'One of the pools in the Lowfen is not very deep, and has toes.'),
  secret('breath', 'The moss rises and sinks, as slowly as the breath of someone who sleeps deeply. Hum beside it, and the next breath is a longer one. Nobody has ever dug here, and nobody should.', 'High up on the heath, in one certain place, lay your hand on the ground and wait. It moves.'),

  // Where the story of the carved stones leads. The stones themselves stand in front of it.
  page('carvings')('at-rim', 'Where they looked back', 'A ledge high up on the wall of the canyon, with a small flower for each of the pictures, and all of them glow at night. From here you see all of it at once. They must have stood here for a while before they left.', 'This page belongs to a place, not to a stone. No path leads there. But who says that a path has to lie on the ground?'),
];

const byName = new Map(PAGES.map((p) => [p.name, p]));
export const pageOf = (name: string): Page | undefined => byName.get(name);

/** The page of a kind of plant. Small pads, great pads and hanging vines have none of their own. */
export const PLANT_PAGES: Readonly<Record<string, string | null>> = {
  tree: 'fantree', lantern: 'lantern', sail: 'sail', globe: 'globe', bell: 'bell', fern: 'fern', reed: 'reed', cushion: 'cushion', rush: 'rush', lily: 'rock-lily', step: 'step', parasol: 'parasol',
  hero: 'at-tree', elder: 'at-elder', raft: 'at-pads', pads: null, vine: null,
};
