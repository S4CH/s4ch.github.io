+++
title = "Completing Northlight"
date = '2026-12-12T01:00:00Z'
author = 's4ch'
description = "Advent of Pwn 2026 day 12: Completing Northlight, a pwn.college writeup."
summary = "The last door sends you back to day 1's MMO and asks you to finish it: seven quests, fourteen skills at level 50. I never played. The server believes whatever the page says another player did, pays quest rewards before it records them, forgets your attack cooldown on every reconnect, and lets a reindeer shove you through a wall."
slug = 'day-12-completing-northlight'
draft = false

categories = ['writeups']
series = ['Advent of Pwn 2026']
tags = ['ctf', 'pwn.college', 'advent-of-pwn', 'writeup', 'game-hacking', 'mmo', 'peer-to-peer', 'trust-boundary', 'generators', 'automation', 'websocket']

day = 12
status = 'Solved'
first_blood = true
difficulty = 'Hard'
platform = 'pwn.college'
challenge_class = 'game logic / peer trust and knockback'

ShowReadingTime = true
ShowWordCount = true
showtoc = true
tocopen = true
+++

> *"On Day 01 you were introduced to Northlight, a peer-to-peer MMORPG at the North Pole. You
> must now complete the game. Worried that might take a while? Don't worry! Festive times call
> for Double XP! Santa has constructed a very weird machine for you, with lots of gifts hiding
> in the code for you to find and enjoy."*

Day 1 was one missing check, and thirty-six steps through a wall of light. Day 12 is the same
game with that check added, and the same lesson four more times in places the day 1 fix never
reached.

---

## The short version

Santa no longer hands over the banner for walking up to him. He wants all seven quests at `DONE`
and all fourteen skills at level 50 first, and then he gives you a cape with the flag sewn into
the hem.

I did not play the game. I read the server, found four of the "gifts" the challenge text
promises, and wrote a bot that leans on all of them:

1. **A friend who believes everything.** The server trusts other players' game servers, and the
   page is what relays their packets. One WebSocket can therefore be my elf *and* a fake peer at
   the same time. That buys free items in any quantity, free monster kills with their quest
   drops, and a bodyguard.
2. **Paid before the paperwork.** Several quest scripts grant XP, then say a line, then advance
   the quest. Close the dialog after the XP and the quest never advances. Talk again. Repeat.
3. **Turning it off and on again.** Reconnecting resets the attack cooldown, so a bot that
   reconnects before every swing attacks once a tick instead of once every two seconds.
4. **A reindeer with a sweet tooth.** Comet charges you for candy canes and shoves you three
   tiles. The Veil is two tiles thick, and the shove only checks the tile you land on.

Crafting and gathering I did honestly, with dishonestly acquired materials and tools.

**Root cause:** every "another player did X" event in this game is really "the player's own page
says another player did X", and the server has no way to tell the difference.

## Where the flag went

It is still the `flag` case on the Pole object, same as day 1, but it grew a bouncer
(`server/server.js:862-881`):

```js
case 'flag': {
  if (!QUESTS.every((q) => this.q(q.key) === DONE) || !SKILL_IDS.every((id) => p.lv[id] >= MAX_LEVEL)) {
    return this.startDialog(say('Santa', "Ho ho ho! I don't think you're quite ready for that yet, little one. ..."));
  }
  ...
  P.give(p, 'northlight_cape');
  P.give(p, 'north_star_nectar', SANTA_NECTAR_DOSES);
  p.qv.northlightCape = 1;
  this.giftRevealAt = this.tickNo + 16;
  return this.startDialog(flagGift());
}
```

The banner does not print the flag any more. You get a cape, and the flag is stitched inside it
(`server/server.js:260-266`):

```js
case 'examineCape': {
  const item = cmd.slot === 'neck' ? p.equip.neck : Number.isInteger(cmd.slot) ? p.inv[cmd.slot]?.id : null;
  if (item === 'northlight_cape' && p.qv.northlightCape && !this.giftRevealAt) {
    this.msg(`Stitched inside the cape’s hem: ${this.io.flag()}`, 'quest');
  }
  return;
}
```

So the checklist is all seven quests at `DONE` (`server/content.js:21-73`), all fourteen skills
(`shared/data/skills.js:4-19`) at `MAX_LEVEL = 50` (`shared/constants.js:16`), which is
`XP_TABLE[50] = 101333` XP each, standing at the Pole on (96, 96) inside the Veil, four free
inventory slots, sixteen ticks of patience, then `examineCape`.

The obvious shortcut is to read `/flag` directly. That road is closed. `server/main.js` reads the
flag once at startup, then drops privileges after `listen()`:

```js
function settle() {
  const owner = statSync(PUBLIC);
  if (process.getuid() !== 0 || owner.uid === 0) return;
  process.setgroups([]);
  process.setegid(owner.gid);
  process.seteuid(owner.uid);
}
```

`seteuid`, not `setuid`, so the process keeps real and saved uid 0 with euid 1000. A nice
detail, and useless to me: the flag is already a string in memory, `/flag` on disk is root 0400,
and the only code path that ever prints it is the cape. Fine. We play.

## Double XP is real, and it stacks

The challenge text is not teasing (`server/server.js:231-234`):

```js
gainXp(skill, amount) {
  const p = this.p;
  const potionMultiplier = P.hasEffect(p, 'xp', this.tickNo) ? 1 + p.effects.xp.mag : 1;
  amount = Math.round(amount) * 2 * potionMultiplier;
```

Every XP gain is doubled unconditionally. North Star Nectar is `['xp', 1, 1000]`
(`shared/data/items.js:119`): magnitude 1, so another factor of 2, for 1000 ticks of five
minutes. Everything below runs at x4, because the bot keeps nectar up permanently. Santa gives
you three bottles along with the cape, which is generous timing, given that you need every skill
at 50 to receive them.

Where the nectar comes from is the first gift.

## Gift 1: the peer is whoever the page says it is

Northlight is peer to peer. Each player runs their own game server, and the servers talk over a
LiveKit mesh in the browser. The page carries peer traffic into its own server's WebSocket
(`public/src/client/game.js:72-74`):

```js
onOpen:   (id)        => this.send({ c: 'net.open', id }),
onClose:  (id)        => this.send({ c: 'net.close', id }),
onPacket: (from, pkt) => this.send({ c: 'net.msg', from, pkt }),
```

and the server takes those at face value (`server/server.js:282-284`):

```js
case 'net.open': return this.peerOpen(cmd.id);
case 'net.close': return this.peerClose(cmd.id);
case 'net.msg': return this.peerPacket(cmd.from, cmd.pkt);
```

Nothing ties `from` to a peer that exists. It is whatever string my socket says it is. So the bot
opens one WebSocket, boots the elf, then sends `net.open` for an invented peer called
`workshopelf7` and starts speaking for it. The server only listens to peers that are known and
nearby (`server/peers.js:165-169`), so the fake peer opens with a `PRESENCE` in my chunk and a
`STATE` that parks it on my tile. After that it is a trusted neighbour.

### Free items, up to ten million at a time

Peers can drop things and hand them over. The flow is DROP, then I ask with TAKE, then they
answer with GIVE (`server/peers.js:271-276`):

```js
onPeerDrop(r, d) {
  const gid = d[0] | 0, item = String(d[1]), n = Math.max(1, Math.min(1e7, d[2] | 0)), ...
  if (!ITEMS[item] || ITEMS[item].quest || until <= t || this.theirs.size > 200) return;
```

and on the way back (`server/peers.js:222-230`):

```js
case OP.GIVE: {
  const key = r.id + ':' + (pkt[1] | 0), g = this.theirs.get(key);
  if (!g || !g.asked) return; // only what we asked for
  this.theirs.delete(key);
  this.award(g.item, g.n);
```

"Only what we asked for" is the entire defence, and I am the one asking. Any non-quest item, any
quantity up to ten million. The only filter is `quest: true`, which is why the cape, the Naughty
List and the Yule Bell still have to be earned, or at least looted.

One wrinkle cost me a few minutes early on: `groundTick` checks `P.canHold` before it sends TAKE
(`server/server.js:819`). With a full pack the gift silently delivers zero. My inventory filled
with leftovers from the dialog loops and two quest phases stalled until the bot learned to drop
junk first.

### Free kills, with the quest drops attached

A monster in a fight belongs to whoever claimed it, and a peer may announce that it owns one,
where it is, and how hurt it is (`server/peers.js:243-256`):

```js
rt.mode = THEIRS; rt.owner = r.id;
rt.x = clampX(x); rt.y = clampY(y);
rt.hp = Math.max(1, Math.min(NPCS[n.type].hp, hp));
```

Any monster, on any tile. Krampus lives at the far end of his Hollow behind a gate and a glacier.
The fake peer says he is standing next to me, and now he is.

Swinging at someone else's monster marks me as assisting, hit or miss
(`server/combat.js:83-86`). When the owner reports it dead (`server/peers.js:258-269`):

```js
rt.mode = DEAD; rt.respawnAt = respawnAt;
if (r && p.assist.has(id)) {
  p.assist.delete(id);
  this.lootFor(n, x, y);
}
```

`lootFor` rolls the normal drop table and then the quest drops from `onKill`
(`server/content.js:82-93`): snowling counters for First Snow, the Naughty List from coal imps,
the winding key from the Nutcracker General, the Yule Bell from Krampus. So a kill is three
packets: peer claims the monster beside me, I swing once, peer says it died. Krampus is level 60
and hits "like a rockslide". He dies to one swing that may well have missed, and he never gets a
turn.

### A bodyguard, for free

Monsters owned by someone else never attack me. My server only simulates `p.combatNpc` against
me, `npcTick` bails if the target is not `MINE`, and `aggroScan` only looks at idle ones. If two
players claim the same monster, the earlier claim wins (`server/peers.js:248`):

```js
const theyWin = claimTick < rt.claimTick || (claimTick === rt.claimTick && r.id < p.id);
```

So every tick the bot looks for anything fighting me and has the fake peer claim it with
`claimTick = tick - 200`. It always wins, the monster becomes someone else's problem, and it
stops. Walking through zones forty levels above me got a lot less exciting.

## Gift 2: the reward is paid before the quest is written down

Quest conversations are generators (`server/content.js:3-9`). The server steps them one click at
a time, and the script calls `s.xp(...)` and `s.setQ(...)` wherever the author felt like it.
Here is Elder Tannen when you bring him logs (`server/content.js:114-134`):

```js
if (st === 1) {
  if (!s.has('pine_logs', 3)) { ... return; }
  s.take('pine_logs', 3);
  s.xp('woodcutting', 60);
  yield* say(E, "Good wood, cleanly cut. You'll do.", ...);
  const c = yield* ask('The sword. (Melee)', 'The bow. (Ranged)', 'The staff. (Magic)');
  ...
  s.setQ('first_snow', 2);
```

The XP lands. Then the script yields a line and waits for my click. If I close the window instead
of clicking, `endDialog` calls `gen.return()` and throws the generator away
(`server/server.js:209-214`). The `setQ` never runs. The quest is still at stage 1, so talking to
him again costs three more logs and pays again. Logs are a gift. So is everything else.

Four conversations have this shape:

| who | stage | costs | gives | per talk at x4 | talks to 50 |
|---|---|---|---|---|---|
| Elder Tannen | First Snow 1 | 3 pine logs | woodcutting 60 | 240 | 423 |
| Mrs. Claus | Runaway Batch 1 | 6 gumdrops | cooking 100 | 400 | 254 |
| Pip | Wrong Pole 1 | 3 cooked char | fishing 200 | 800 | 127 |
| Elder Tannen | Silent Night 3 | nothing | best style 5000, defense 2500 | 20000 / 10000 | 6 / 11 |

The rest are written correctly: Coalbert, Snowbell, Mrs. Claus stage 2, Pip's ending and the end
of First Snow all call `setQ` immediately after the XP with no yield in between.

Woodcutting went from 0 to 50 in about four minutes, including one restart because I had the game
open in a browser tab and it booted the elf out from under my bot.

The Silent Night loop is the best of them, free and enormous, but look at what "best style"
means (`server/server.js:186`):

```js
bestStyle: () => ['melee', 'ranged', 'magic'].reduce((a, b) => (p.xp[b] > p.xp[a] ? b : a)),
```

Whichever style already leads. So the loop feeds one style forever and the other two get nothing.
Mine finished at 303,999 melee, with ranged and magic still at zero. Hitpoints is not a reward in
any quest at all. Those three needed the next gift.

## Gift 3: the attack cooldown does not survive a reconnect

A swing schedules the next one a weapon speed away (`server/combat.js:49-50`):

```js
if (this.tickNo < p.attackAt) return;
p.attackAt = this.tickNo + w.speed;
```

Speeds run 5 to 8 ticks, and a tick is 300 ms. But `attackAt` is not saved, and `boot` sets it to
zero (`server/server.js:79`). Booting is something any socket may do at any time: `play()` stops
the old game, which flushes the save, then builds a fresh `GameServer` and boots it from that
save (`server/main.js:108-133`).

So the combat trainer is a loop of: new socket, boot, open the fake peer, have it hold a dummy
monster on the next tile, swing once, close. One swing per reconnect, which is roughly one per
tick instead of one per two seconds. Every few minutes it drops back into a normal session to
re-drink nectar and re-pick gear and dummy for the current level. The first ranged round went
from 0 to 34,144 XP in three and a half minutes.

Hitpoints rides along, since every hit also grants `dmg * 1.33` to hp (`server/combat.js:80`).

It does nothing for skilling, though. A gather waits `GATHER_TICKS` from the moment the errand
starts, and a craft is an intent that boot wipes. Rebooting only restarts the wait.

## The honest half: crafting and gathering

Smithing, fletching, enchanting and herblore are real crafting with gifted materials: pick the
recipe with the best XP per tick at the current level and no quest inputs, gift exactly enough
material to fill the pack, open the station, make 99, drop the output, repeat. Honest crafting,
dishonest shopping.

Mining and foraging are real gathering. The bot gifts itself every pickaxe tier, keeps Gatherer's
glögg for the roll bonus, a Hearthfire tonic against the cold and nectar running, and scores
nodes by `xp * chance / distance`. This part is just time, and it was the slowest thing in the
run.

## Gift 4: over the Veil on a reindeer

Everything is level 50, every quest is done, and Santa is still behind a wall of light.

Day 1's bug was `plot()` not checking terrain. It checks now (`server/server.js:352`), and
`canStep` refuses blocked tiles and corner cutting. So I listed every place the player's position
is written:

```
player.js:56    p.x = save.x | 0   (load; save is root only)
server.js:74    blocked? -> SPAWN  (boot)
server.js:736   p.x = x            (tickMove, via plot(), checked)
server.js:795   p.x = x            (placeAt)
```

`placeAt` is called by `teleport`, whose destinations are all fixed, and by one other thing
(`server/server.js:779-790`):

```js
knockback(dx, dy, tiles) {
  const p = this.p;
  dx = Math.sign(dx); dy = Math.sign(dy);
  if (p.hp <= 0 || (!dx && !dy)) return false;
  for (let step = tiles; step >= 1; step--) {
    const x = p.x + dx * step, y = p.y + dy * step;
    if (this.world.blocked(x, y)) continue;
    this.placeAt(x, y);
    return true;
  }
  return false;
}
```

It tries the farthest tile first and checks only the tile you land on. Never the ones in between.
This is day 1's bug wearing a different coat: a movement that validates the destination and not
the path.

The only caller is `cravingHit`, with `SHOVE = 3`, and the only NPC in the game with a craving is
Comet (`shared/world/gen.js:290-293`). Hazel at the stables even warns you: "Don't feed Comet
candy canes. I mean it. He gets ideas."

Comet roams until a candy cane of mine is within ten tiles, walks over and eats it, then sniffs
for the next. When none are left, if I am within six tiles **and still carrying a cane**, he
lowers his head, picks a direction straight at me, winds up for three ticks and charges two tiles
a tick. His own steps go through `canStep`, so he cannot cross the Veil. I can, if he hits me.

The Veil ring sits at radius 9 around the Pole. Straight north, from my own copy of the world
generator:

```
(96,80)  open      d=16   <- lure cane
(96,85)  open      d=11   <- stand here
(96,86)  VEIL      d=10
(96,87)  VEIL      d=9
(96,88)  open      d=8    <- inside
```

Two tiles thick. Comet eats the lure at (96,80), sees me five tiles south with a cane in my pack,
charges south, gets adjacent at (96,84), and `knockback(0, 1, 3)` tries (96,88) first. Open snow.
I land inside the ring.

Getting him there took eight attempts across three runs, and two details in `combat.js` decided
all of them:

- The charge only starts if I am **carrying** the treat. My first trail spent all sixteen canes,
  so Comet followed it the whole way and then stood there, perfectly content.
- Ground items expire after `GROUND_TICKS = 500`, which is 150 seconds. A trail laid from the
  lure backwards expires at the lure end first. Comet ate the three canes nearest his paddock
  while the far end had already timed out. Six attempts died exactly this way.

What finally worked was to stop laying a trail and lead him instead: gift 22 canes, walk to a tile
eight steps from Comet, drop one, then walk the entire path to the lure in a single `walk`
command, dropping a cane every seven steps without stopping, since `item drop` does not cancel a
path. We both move one tile a tick and he loses a tick or two at each cane, so I stay ahead of him
and every cane he reaches is fresh.

```
02:14:39 lead: comet 119 147 start 123 140 len 73 canes 22
02:15:00 lead: at lure, drops 11 canes left 12 comet [108,96]
02:15:01 lead: at spot {"x":96,"y":85}
02:15:07 wait 20 comet [96,84] me 96 88
02:15:07 after charge {"x":96,"y":88} inside true
```

Twenty seconds from the paddock to the lure, then one charge. From inside, the Pole is an
ordinary walk across snow. Drop junk until four slots are free, pull the banner, sit through
Santa's lines, wait out the sixteen tick reveal timer, and examine the cape:

```
02:15:16 MSG Stitched inside the cape’s hem: pwn.college{...}
02:15:17 levels melee:50 ranged:50 magic:50 defense:50 hp:50 woodcutting:50 fletching:50
         mining:50 smithing:50 foraging:50 enchanting:50 fishing:50 cooking:50 herblore:50
```

## What did not work

| idea | why not |
|---|---|
| Walk through the wall, like day 1 | `plot()` runs `canStep` now |
| Edit the save | `/var/lib/northlight/elf.json`, 0600 root, uid checked, `O_NOFOLLOW`, opened before privileges drop |
| Forge a save through the save path | `keepElf` only accepts real save events and `toSave()` copies real state |
| Read `/flag` through the static file server | it serves a directory I own, but euid is already 1000, so a symlink opens as me and fails |
| Read it through `/proc/self` | reopening `/proc/self/fd/N` rechecks the root 0600 inode, and `/proc/self/mem` stats as size 0 with no Range support |
| Patch the modules the server imports | `public/src/shared` is a copy, not a symlink, and modules load once at startup |
| Stronger potions | effect magnitude comes from a fixed table, or from a save I cannot write |
| Gift myself the cape | `quest: true`, filtered in `onPeerDrop` |
| Steer `bestStyle` | it is always whichever style leads, so once melee passes 101k the others cannot catch up |
| 32-bit tick truncation on peer packets | every peer tick goes through `tick()`; a NaN only freezes one NPC |

## The cabbage was not a hint

At one point a chat bubble in the browser announced that "order of the cabbage will reign
supreme". It reads exactly like a planted clue. It is not in the challenge source at all, and
grep for `cabbage` returns nothing. Peer chat is relayed and displayed under the peer's name, and
the LiveKit mesh connects you to other people playing the same day. That was another player.

Long may the cabbage reign.

## By the numbers

First run, workspace boot to flag: **2h15m**, most of it debugging and slow gathering. Afterwards
the author mentioned a sub-30-minute route exists, so I reran the whole thing on a fresh elf with
what I had learned:

| finished | phase | took | floor |
|---|---|---|---|
| 03:11:49 | all quests, woodcutting, cooking, fishing, melee, defense, smithing | 29.0 min | ~12 min, 9 lost to pack-full stalls |
| 03:19:08 | fletching | 7.3 min | |
| 03:23:20 | enchanting | 4.2 min | |
| 03:31:15 | herblore | 7.9 min | |
| 03:43:57 | mining | 12.7 min | 8.4 |
| 04:00:03 | foraging | 16.1 min | 11.6 |
| 04:22:33 | ranged, magic, hitpoints | 22.5 min | ~11 |
| 04:42:08 | Veil and cape | 19.6 min | ~1, five failed leads |

**1h59m19s** from fresh boot to the flag message. Without the stalls and the Veil trouble it
would have been around 1h30m.

## Why I do not think 30 minutes is reachable the way I played

Every XP source except dialog runs once per game tick, and the tick is pinned to the wall clock.
`pump()` only advances while `tickNo < floor(Date.now() / 300)`, and a reboot sets `tickNo` to
that same wall clock value, so rebooting never replays a tick. `tick()` calls `tickIntent()`
once, and `p.intent` holds exactly one errand, so a tick is one swing, or one gather roll, or one
craft step. Never two.

Three skills have no dialog loop and no recipe, so they can only ever grow one action per tick:

| skill | only source | best rate | ticks to 50 | minutes |
|---|---|---|---|---|
| foraging | gathering, chance caps at 0.75 even with glögg | gingerroot, ~50 XP a tick | 2316 | 11.6 |
| mining | gathering, starmetal pickaxe and glögg | starmetal rock, ~99 XP a tick | 1676 | 8.4 |
| hitpoints | `round(dmg * 1.33)` a hit | birch switch, best gear, max hit 17 | ~2200 swings | 11.0 |

That is 31 minutes for those three alone, before anything else happens.

I did not want to take my own arithmetic on faith, so I built a harness that loads the real
`GameServer` with a fake clock and a forged save, which runs thousands of ticks in seconds. It
agreed: foraging at level 50 pays 45.2 XP a tick against a model of 49.5, and hitpoints with a
reboot every tick pays 45.2 against 5.6 without. Then two hill climbers, one mutating command
patterns around each tick and one tagging every XP grant with the action behind it. Six runs and
about 30,000 patterns later the best foraging rate was 48.8 a tick, every run independently
learned to stop rebooting, and an exhaustive 3,375-pattern pair test found **zero** ticks where
two XP sources landed together. That matches the code: `obj`, `npc`, `talk` and `make` all
overwrite the single `p.intent`.

So a sub-30 run has to break one of those rules: a second action per tick, a bigger multiplier,
or foraging and mining XP from somewhere other than `gatherTick`. I read every `gainXp` caller
and every command handler and found none of the three. The author later described the fast route
as "lots of agentic hill climbing, and combining lots of crazy vulns" rather than one big bug,
which fits everything above except my own floor. One of my assumptions is wrong somewhere and I
have not found which, and that is the honest end of this writeup.

## What was supposed to stop me

| control | why it failed |
|---|---|
| Peers may only give what you asked for | I am the one asking, and the peer is a string I chose |
| Peers may only act near you | the same socket sends the presence that establishes "near" |
| Quest items cannot be traded | correct, and the only part of the peer protocol that held |
| Contested monster claims resolve by tick | my fake peer backdates its claim by 200 ticks and always wins |
| Quest state advances when the quest is complete | the reward is paid several yields earlier |
| Weapon speed limits attack rate | the cooldown lives on the session, not in the save |
| The Veil is impassable terrain | the terrain check moved to `plot()`, and knockback does not use `plot()` |
| The flag is root 0400 and the server drops privileges | both true, and irrelevant: the flag was read into memory first |

## Fix

- Do not let the page name its own peers. Peer identity has to come from the transport, not from
  a field in a packet the client composes.
- Treat "a peer says it killed something" as a claim to verify, not an event to act on. Loot and
  quest drops are the part that pays, so that is the part that needs an authority behind it.
- In a quest script, grant the reward and write the stage together, or at least in that order
  with nothing yielding in between. A generator that can be abandoned mid-script has a commit
  boundary at every single `yield`.
- Keep per-session combat state in the save, or recompute it from a saved timestamp. Anything
  that resets on reconnect is free to whoever can reconnect.
- Validate the whole path in `knockback`, exactly as `plot()` now does. "Where you land is legal"
  was the day 1 bug, and it survived the day 1 fix in a different function.

## Files

- `bot/nl.mjs` the core: one WebSocket that boots the elf and also speaks as the fake peer, plus
  gifts, peer kills, the bodyguard, walking and errands
- `bot/phases.mjs` named phases for every quest, the dialog reward loops, crafting, gathering,
  combat setup and the Veil crossing
- `bot/run.mjs` runs named phases in order on one session
- `bot/fast.mjs` the reboot-per-swing trainer for ranged, magic and hitpoints
- `bot/floor.mjs` the XP-per-tick floor calculation for the three slow skills
- `bot/lab/` the fake-clock harness, the hill climbers and the pair test
- `challenge/` the game as shipped: `server/`, `shared/` and the page

Twelve doors, twelve writeups. Same wall as day 1, crossed by a reindeer.
