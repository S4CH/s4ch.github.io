+++
title = "Krampus's Labyrinth"
date = '2026-12-08T04:00:00Z'
author = 's4ch'
description = "Advent of Pwn 2026 day 8: Krampus's Labyrinth, a pwn.college writeup."
summary = "A wrong door doesn't fail, it drops you in an illusion with no exit. But there is no rand() anywhere, so the map is callable out of the binary."
slug = 'day-08-krampuss-labyrinth'
draft = false

categories = ['writeups']
series = ['Advent of Pwn 2026']
tags = ['ctf', 'pwn.college', 'advent-of-pwn', 'writeup', 'reversing', 'gdb', 'ncurses', 'graph-search', 'stripped-binary']

day = 8
status = 'Solved'
difficulty = 'Hard'
platform = 'pwn.college'
challenge_class = 'reversing / gdb scripting'

ShowReadingTime = true
ShowWordCount = true
showtoc = true
tocopen = true
+++

> *"Never take even one step off the true path, or you fall into Krampus's illusion: a place
> with no exit."*

---

## The short version

A gorgeous ncurses dungeon crawler. Rooms with four doors each, three hidden keys, frosted doors,
truecolor art, an intro cutscene. Pick the wrong door and you don't get told. You just slide
into an "illusion" that looks exactly like the real labyrinth and has no exit. You can wander it
forever believing you're making progress.

So you can't brute-force it interactively: failure is invisible.

But there's no `rand` anywhere in the binary. The maze is fixed. It's stored as an obfuscated
hash-walk rather than a plain table, which stops you from just reading the edges out of
`.rodata`, except you don't have to read them. The binary is world-readable, so you take a copy,
let `ld.so` relocate it, and then **call the maze function yourself** from gdb for every
(room, door) pair. That hands you the graph. BFS it, get 22 doors, type them in.

**Root cause:** the whole thing is a client-side secret. The map lives in the process you
control, and the function that walks it is callable with arguments you choose.

---

## Recon: there is no randomness in the import list

| Property | Value |
|---|---|
| `/challenge/krampus` | setuid root, PIE, **stripped**, 521 KB |
| UI | ncurses, needs a TTY and ≥64×22 |
| `.rodata` | 0x5d024, 381 KB |
| `.text` | 0x1ef1e, 126 KB |
| Randomness | **none**, no `rand`, `srand` or `time` imported |
| Flag | `fopen("/flag")` → `getline` → `printf` after `endwin` |

That "no randomness" line is the one that matters. The import list is `clock_gettime`, `cosf`,
`expf`, `hypotf`, `powf`, `sinf` (animation timing and colour maths), and nothing that would
seed a maze. Whatever the labyrinth is, it's the same one every run.

Also worth noting early: `-rwsr-xr-x`. Setuid, but world **readable**, so I can take a copy and
do anything I like to it.

---

## Finding the win: a fake ending that looks exactly like the real one

The strings give the shape of it:

```
Santa hands you the flag:
Krampus: Santa is not coming for you.
It looks exactly like the real thing. The same rooms. The same doors.
Three keys are hidden along your journey: brass, silver and gold.
Frost seals this door. It needs the %s key.
```

`"Santa hands you the flag:"` is at file offset `0x3eb3`, and exactly one instruction references
it:

```
   60e00:	mov    0x20d21(%rip),%rsi        # 81b28 <memset@plt+0x2908>
   60e07:	lea    -0x5cf5b(%rip),%rdi        # 3eb3 <__cxa_finalize@plt-0x7b0bd>
   60e0e:	xor    %eax,%eax
   60e10:	call   7efd0 <printf@plt>
```

Walking back from there, the flag routine is the usual: `fopen("/flag","r")`, `getline` into a
global, `strcspn` to chop the newline, and a flag at `0x81b30` saying whether it worked. If that
flag is zero you get `"Santa lost your present"` and `exit(2)`.

The interesting part is who calls it. Here's the door handler:

```
   60b7a:	add    $0xffffffcf,%r13d
   60b7e:	cmp    $0x3,%r13d
   60b82:	ja     6045a <__cxa_finalize@plt-0x1eb16>
   60b88:	movzwl 0x20cc1(%rip),%eax        # 81850 <memset@plt+0x2630>
   60b8f:	lea    0x0(%r13,%rax,4),%esi
   60b94:	lea    0x1f6ed(%rip),%rdi        # 80288 <memset@plt+0x1068>
   60b9b:	lea    0x20cae(%rip),%rdx        # 81850 <memset@plt+0x2630>
   60ba2:	call   60ec0 <__cxa_finalize@plt-0x1e0b0>
```

`0xffffffcf` is `-0x31`, so `r13d` becomes `key - '1'`, bounded to 0..3, the four doors.
`0x81850` is a `u16` holding the current room. The index is `room*4 + door`, `0x80288` is the
maze structure, and `0x60ec0` is the function that takes a step.

Then the return value is dispatched:

```
   60ba7:	movzwl %ax,%eax
   60baa:	test   %ax,%ax
   60bad:	je     60bb9 <__cxa_finalize@plt-0x1e3b7>
   60baf:	cmp    $0x4,%eax
   60bb2:	jne    60c32 <__cxa_finalize@plt-0x1e33e>
   60bb4:	mov    $0x2,%eax
```

Chase the comparisons and it comes out as: **0 = ordinary move**, **1/2/3 = you picked up a key**
(the caller bumps a counter at `0x81bc4`), and **4 = you're out**; that branch lands on `0x60cc1`,
which is the `fopen("/flag")` I just found.

So the entire challenge reduces to: find a door sequence that makes `0x60ec0` return 4.

---

## Why you can't just read the map

I expected `0x80288` to be a flat array I could dump out of the file. It isn't. The function at
`0x60ec0` is a hash walk:

```
   60f3e:	mov    %r12,%rax
   60f41:	shr    $0x1e,%rax
   60f45:	xor    %r12,%rax
   60f48:	imul   %r13,%rax
```

`shift right 30, xor, multiply` is SplitMix64-style mixing, and it's running against a struct
with a dozen fields (`0x00`, `0x08`, `0x10`, `0x18`, `0x20`, `0x28`, `0x2c`, `0x30`, `0x34`,
`0x38`): multipliers, a mask width, a table pointer, a capacity. It's a perfect-hash or
cuckoo-style map, so the edges are not laid out anywhere in order. Reconstructing the hash by
hand is a real afternoon's work.

So don't. The function is right there and it takes arguments.

---

## Calling the maze yourself: run it under gdb and ask it for every door

The plan: copy the binary somewhere I own, run it under gdb, stop once the loader has applied
relocations, and then call `0x60ec0` directly for every room and door.

The first attempt died immediately:

```
Krampus only plays with real children (needs a TTY).
[Inferior 1 (process 340) exited with code 01]
```

`isatty` check. I'd broken on the step function, which means the program had to actually reach
the game, and it can't, under `gdb -batch` with no pty.

But I don't need the game running at all. I only need `.data.rel.ro` relocated, and `ld.so` does
that before it ever transfers control to the executable. So break on the ELF entry point instead
(`readelf` says `0x60010`), which is before `main` and therefore before the TTY check:

```python
gdb.execute("starti")
...
gdb.execute(f"break *{base + ENTRY}")
gdb.execute("continue")
```

From there, stepping is three lines:

```python
def step(room, door):
    inf.write_memory(scratch, struct.pack("<H", room))
    v = gdb.parse_and_eval(
        f"((unsigned short(*)(void*,unsigned int,void*)){STEP})"
        f"((void*){TABLE}, {room*4+door}, (void*){scratch})")
    return int(v) & 0xffff, struct.unpack("<H", inf.read_memory(scratch, 2))[0]
```

`scratch` is a chunk of stack well below `$sp` standing in for the current-room variable, so the
real one never gets clobbered. Then flood-fill from the starting room:

```
BASE 0x555555554000
START 10382
ROOMS 484 EDGES 1936 WINS [(50098, 0), (20321, 0), (19114, 0), (6627, 0)]
```

484 reachable rooms, 1936 edges, and four doors that return 4. Room ids are 16-bit and sparse:
`10382`, `50098`, which is consistent with them being hash keys rather than array indices.

The return-value spread across the whole graph is a nice sanity check on my reading of the
dispatch:

```
Counter({0: 1892, 2: 24, 3: 8, 1: 8, 4: 4})
```

1892 ordinary moves, 40 key pickups, 4 exits. Three key *types*, many rooms that grant them.

BFS to the nearest 4, and the answer is 22 doors:

```
2431224113113114243241
```

Pleasingly, every step on that path returns 0: the shortest route doesn't need a single key.
All that frosted-door machinery is on the scenic route.

---

## Typing it in took longer than the reversing

This took longer than the reversing, which is embarrassing but instructive.

First try: shove the whole string at the pty and grep the output. Nothing. No flag, no "you
found your way out", no "not coming for you", no recognisable anything.

Second try: print the header line after every keypress, and the problem is obvious:

```
  6 key='2'   | * THE HOUSE
  7 key='4'   | * THE HOUSE
  8 key='3'   | * THE HOUSE
  9 key='1'   | * THE HOUSE
 10 key='2'   | * THE SNOWY WOODS
```

Four door presses, still in the first room. Every move plays an animation, and keys pressed
during it don't advance anything. I was sending at a fixed 0.45 s and the game was dropping most
of them.

The fix is to stop guessing at timing and read the game's own state. The status bar carries
`step %02d`, so: press a key, then poll until the step counter actually changes.

```python
    os.write(fd, k.encode())
    end = time.time() + 6.0
    while time.time() < end:
        pump(0.25)
        if state() != before and state()[0] >= 0: break
```

With that, all 22 steps land:

```
  0 press 2 : step 0->1  room THE HOUSE
  3 press 1 : step 3->4  room THE SNOWY WOODS
  7 press 1 : step 7->8  room THE TOY WORKSHOP
 16 press 2 : step 16->17 room THE FROZEN LAKE
 18 press 3 : step 18->19 room THE CHIMNEY
 21 press 1 : step 21->-1 room THE NORTH POLE                      [S] skip
```

`step -1` because the status bar is gone: THE NORTH POLE is the outro cutscene. The flag prints
*after* `endwin`, so it never appears on the curses screen at all. It goes to plain stdout once
the UI tears down. Sixteen more `S` presses to skip the outro, grep the raw pty bytes rather than
the rendered screen, and there it is.

---

## Root cause: deterministic is the whole vulnerability

**"Deterministic" is the whole vulnerability.** The illusion mechanic is genuinely good design:
it makes guessing useless, because you can't tell a wrong answer from a right one. But it defends
the *interactive* channel only. The map still has to exist somewhere, and it exists inside a
process I control. The moment there's no randomness and no server, the secret isn't a secret, it's
just obfuscated.

**Don't reimplement a function you can call.** My first instinct at the SplitMix mixing was to
sit down and reverse the hash. That's hours. Letting the loader set the structure up and then
calling the function 1,936 times is twenty minutes, and it can't be wrong about the semantics
because it *is* the semantics. Worth asking early: do I need to understand this code, or do I
just need its answers?

**Break before the thing that stops you.** The TTY check killed my first run, and the instinct
was to go build a pty for gdb. The actual fix was to notice I never needed `main` at all. The
data I wanted was ready before the program got a say. Relocation happens in `ld.so`; the entry
point is a fine place to stand.

**Sync on the program's state, not on a timer.** The 45 minutes I lost were all in the replay,
and entirely because `sleep(0.45)` is a guess about someone else's animation. The game was
printing `step 07` on screen the whole time. Poll the thing that tells you the truth.

---

## Files

| path | what |
|---|---|
| `graph.py` | gdb script: break at ELF entry, call the maze function for all (room, door), flood-fill |
| `walk.py` | the replay driver: presses doors and waits for the step counter to advance |
| `kr.py` | a small ANSI screen emulator, so the ncurses output can be read as text |
| `path.txt` | the 22 doors: `2431224113113114243241` |
| `src/graph.txt` | the extracted graph, 1,936 edges as `room door ret newroom` |

Reproduce: `gdb -batch -x graph.py` to rebuild `graph.txt`, BFS it for the door string, then
`python3 walk.py "<doors>SSSSSSSSSSSSSSSS"`.
