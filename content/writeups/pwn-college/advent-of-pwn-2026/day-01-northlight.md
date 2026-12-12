+++
title = 'Northlight'
date = '2026-12-01T12:00:00Z'
author = 's4ch'
description = 'Advent of Pwn 2026 day 1: Northlight, a pwn.college writeup.'
summary = "They built a whole peer-to-peer MMORPG. You don't have to play any of it. The server never checks the terrain on a path you hand it."
slug = 'day-01-northlight'
draft = false

categories = ['writeups']
series = ['Advent of Pwn 2026']
tags = ['ctf', 'pwn.college', 'advent-of-pwn', 'writeup', 'mmorpg', 'client-trust', 'websocket', 'game-hacking']

day = 1
status = 'Solved'
difficulty = 'Easy'
platform = 'pwn.college'
challenge_class = 'game logic / client-authoritative movement'

ShowReadingTime = true
ShowWordCount = true
showtoc = true
tocopen = true
+++

> *"The sign reads: The North Pole. Please do not touch the Veil. (Everyone touches the Veil.)"*

---

## The short version

They built an entire MMORPG for this. Fourteen skills. Five tiers of gear. Thirteen monsters.
Seven quests. A 192×192 world with a village in it. You are an elf. Santa is standing on the far
side of a wall of aurora called the Northlight Veil, waving at you, and the flag is a banner
flying from the North Pole behind him.

You do not have to play any of it.

The server lets you tell it which way you walked, and it never once checks whether you were
allowed to walk there. So you walk north in a straight line, through the magic wall, and pull the
banner down. Thirty-six steps. That's the whole thing.

---

## Recon: finding where the flag leaves the process

First instinct on something this big is "oh no, I have to level up Woodcutting." So before
touching the game at all, I went looking for where the flag actually leaves the process. Grep
is free:

```
/challenge/server/main.js:25:const FLAG = process.env.FLAG_FILE || '/flag';
/challenge/server/server.js:843:      case 'flag': {
/challenge/server/server.js:850:        return this.msg(`Stitched along the hem: ${this.io.flag()}`, 'quest');
```

So it's in `server.js`, in a `switch`, under `case 'flag'`. Let's see what you have to do to
earn it:

```js
      case 'flag': {
        const santa = this.world.npcs.find((n) => n.type === 'santa');
        this.addFx(['flag', o.x, o.y]);
        if (santa) this.addFx(['emote', 'n:' + santa.id, 'wave']);
        this.sfx('levelup'); this.sfx('santa');
        this.emit({ e: 'flag' });
        this.msg('You haul on the halyard, and the great banner comes down the Pole and into your arms.', 'lore');
        return this.msg(`Stitched along the hem: ${this.io.flag()}`, 'quest');
      }
```

Read that again. There's no check. No "do you have the quest done", no "are you level 40", no
"do you hold the Sleigh Key". It just hands it over. It plays a sound and makes Santa wave at
you, which is a nice touch, and then it gives you the flag.

That `case` lives inside `objTick`, which is the thing that runs when you're walking toward an
object and finally get there. And `objTick` has exactly one condition on it:

```js
  objTick(it) {
    const p = this.p, o = this.world.objects[it.id];
    if (!this.approach(besideRect(o.x, o.y, o.w, o.h), o.x, o.y)) return;
```

Be standing next to it. That's it.

So the fourteen skills and the thirteen monsters and the seven quests are all just... there.
Real, working, and completely beside the point. The actual challenge, the entire challenge, is:

**how do I stand on the tile next to (96, 96)?**

---

## The wall: the Veil is drawn as solid terrain in a ring round the Pole

That's what the Veil is for. The world generator draws a ring around the Pole and makes it solid:

```js
    const d = poleDist(x, y), i = idx(x, y);
    if (d < VEIL_RADIUS - 0.5) { terrain[i] = T.SNOW; reserved[i] = 1; }
    else if (d < VEIL_RADIUS + 1.2) { terrain[i] = T.VEIL; reserved[i] = 1; }
```

and later, when it's working out what you can and can't walk on:

```js
    else if (t === T.WATER || t === T.VEIL) block[i] = Math.max(block[i], 1);
```

`VEIL_RADIUS` is 9. So there's a ring about two tiles thick, nine tiles out from the Pole, and
it's flagged the same way deep water is.

Here's the bit worth noticing though. I generated the world locally and just asked it:

```
blocked(96,105) = true     <- the Veil ring itself
blocked(96,98)  = false    <- inside the ring. ordinary snow.
blocked(96,133) = false    <- where you spawn
```

The **inside is fine**. It's normal walkable snow all the way to the Pole. The ring isn't
protecting a special zone with its own rules. It's literally just a fence. And it's a closed
circle, no gate anywhere. If you can get past the two tiles of fence, you're done.

I did waste a bit of time here. There's a whole `veil` interaction, it's in the list of valid
errands, so I went and read it expecting some kind of boundary check I could argue with:

```js
    this.msg(VEIL_LINES[this.rnd(VEIL_LINES.length)], 'lore');
```

It prints a random line of flavour text at you. That's all it does. Touching the Veil is
atmosphere, not mechanics. Dead end, and in hindsight the sign is openly laughing at you about
it: *"Please do not touch the Veil. (Everyone touches the Veil.)"*

---

## The bug: a route is plotted once and never re-checked against blocked tiles

Now, how does walking work? You don't send "I am at (96, 110)". That'd be too obvious. You send
a **string of directions**. Like `"00011"` meaning north, north, north, east, east. The server
turns that into a list of tiles:

```js
  plot(x, y, dirs) {
    const p = this.p;
    if (typeof dirs !== 'string' || dirs.length > MAX_ROUTE) return null;
    let kept = 0;
    if (x !== p.x || y !== p.y) {
      kept = p.path.findIndex((s) => s[0] === x && s[1] === y) + 1;
      if (!kept) return null;
    }
    const path = p.path.slice(0, kept);
    for (const ch of dirs) {
      const d = ch.charCodeAt(0) - 48;
      if (!(d >= 0 && d < 8)) return null;
      x += DIR_DX[d]; y += DIR_DY[d];
      if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return null;
      path.push([x, y]);
    }
    return path;
  }
```

Go through what it actually checks, because at a glance it *looks* careful:

- is `dirs` a string? yes, checked.
- is it under 1024 characters? checked.
- is every character a digit 0 through 7? checked.
- does every tile land inside the map? checked.

And that's the end of the list. It never asks `world.blocked(x, y)`. Not once.

It's genuinely easy to miss because there *are* four validation checks sitting right there and
they all look reasonable. It feels validated. The thing it forgot is the only thing that
mattered.

And then the function that actually moves you doesn't save it either:

```js
  tickMove() {
    const p = this.p;
    if (!p.path.length) return;
    const [x, y] = p.path.shift();
    p.x = x; p.y = y;
```

`p.x = x; p.y = y`. No check, no clamp, nothing. Just "sure, you're there now."

What makes this nice rather than cheap is that **nothing about the movement is anomalous**. Each
step is still exactly one tile, because `plot` builds it from the direction table. Each step
still costs one game tick. You're not teleporting, you're not moving fast, you're not skipping
anything. You are genuinely walking, at normal speed, through a wall. There's no server-side
signal that would catch it short of checking the terrain, which is the exact thing nobody did.

The Veil was never enforced by the server at all. It was enforced by the *client's* pathfinder,
which politely refuses to route you through `block[]` tiles. The server just assumed the client
would keep behaving.

Which, honestly, the game tells you up front. It's advertised as **peer-to-peer**. The whole
design is "peers tell each other where they are and believe each other." They thought carefully
about not trusting other peers. They forgot the server shouldn't fully trust *its own* player
either.

---

## Getting it to run: two things that fail silently

Couple of things I tripped over.

**Routes don't work on their own.** I tried just sending a `route` command and got absolutely
nothing. No error, no message, just silence. Turns out:

```js
  cmdRoute(cmd) {
    const p = this.p;
    if (p.hp <= 0 || !p.intent || !ERRANDS.has(p.intent.t)) return;
```

You need an `intent` already set: you have to be walking *toward* something. A route from a
standing start is dropped on the floor without a word.

That's annoying for about ten seconds until you look at the dispatcher:

```js
      case 'obj': return this.cmdObj(cmd.id | 0) && this.cmdRoute(cmd);
```

One command does both. `cmdObj` sets the intent to "I'm going to that object", then `cmdRoute`
immediately runs with the same message's `dirs`. So I can say "I'm walking to the Pole" and
"here's my (illegal) route to it" in a single message, which is exactly what the real client does
anyway.

**Where's the Pole?** Ran the generator and asked:

```
id 12 {"id":12,"type":"pole","x":96,"y":96,"w":1,"h":1,"res":false}
```

Object 12. One tile. Spawn is `{x:96, y:133}`, the same column, 37 tiles south. Couldn't be
more convenient. Direction `0` is north (`DIR_DX[0]=0, DIR_DY[0]=-1`), and I want to stop *next*
to it rather than on it, so 36 steps lands me on (96, 97).

```js
const POLE_ID = 12;            // objects[12] = {type:'pole', x:96, y:96}
const SPAWN = { x: 96, y: 133 };
const STEPS = SPAWN.y - 97;    // stop at y=97, one tile south of the Pole
const NORTH = '0';             // DIR_DX[0]=0, DIR_DY[0]=-1
...
send({ c: 'obj', id: POLE_ID, x: SPAWN.x, y: SPAWN.y, dirs: NORTH.repeat(STEPS) });
```

Thirty-six zeroes. That's the exploit.

**Two dumb ones that cost me runs.** `main.js` says `PORT = +(process.env.PORT || 8080)` so I
connected to 8080 and got `ECONNREFUSED`. It's actually on **80**. `ss -ltnp` says so, and so
does the workspace URL (`/workspace/80`), which I'd been given and hadn't read properly. Lesson:
the listening socket is the truth, the default in the source is a guess.

And `ws` is CommonJS, so `import { WebSocket } from '.../ws/index.js'` blows up with *"Named
export 'WebSocket' not found"*. Needs:

```js
import pkg from '/challenge/node_modules/ws/index.js';
const { WebSocket } = pkg;
```

---

## Running it: 36 tiles north, straight through the Veil

```
[lore] Welcome to Northlight.
[quest] Elder Tannen is waiting by the Great Tree. Click him to talk.
routing 36 tiles north through the Veil -> obj 12
[lore] You haul on the halyard, and the great banner comes down the Pole and into your arms.
[quest] Stitched along the hem: pwn.college{...}
```

Poor Elder Tannen is still waiting by the Great Tree. Santa waves as the banner comes down,
because the code makes him wave, and I do like that they bothered.

---

## Root cause: plot() never asks world.blocked()

The fix is one line, in either of two places. Reject the route in `plot()` if
`world.blocked(x, y)`, or re-check in `tickMove()` before assigning. The generator already
computes `block[]` and the client already uses it. The server just never consults it on the
movement path.

The broader thing is that the four checks in `plot()` are a really good example of validation
that *looks* thorough and isn't. Type check, length check, range check, bounds check. Four
things! It feels defended. But all four are about whether the input is well-*formed*, and none
is about whether the action is *allowed*. Those are different questions and it's easy to answer
the first one carefully and then forget you never asked the second.

And the giveaway was in the marketing copy the whole time. "Peer-to-peer MMORPG." The moment a
game tells you it's peer-to-peer, go and read what the server takes on trust.

---

## Files

| path | what |
|---|---|
| `exploit.mjs` | boot a websocket client, then one `obj` command with a 36-step northward route |
| `src/server.js` | `/challenge/server/server.js`: `plot`, `tickMove`, `objTick`, the `flag` case |
| `src/main.js` | the host process: reads the flag, wires up the websocket, `settle()` |
| `src/gen.js` | world generator, where the Veil ring is drawn and marked solid |
| `src/constants.js` | `POLE`, `SPAWN`, `VEIL_RADIUS`, map size |
