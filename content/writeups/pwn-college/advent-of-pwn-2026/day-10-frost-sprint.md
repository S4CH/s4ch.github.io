+++
title = 'Frost Sprint'
date = '2026-12-10T01:00:00Z'
author = 's4ch'
description = "Advent of Pwn 2026 day 10: Frost Sprint, a pwn.college writeup."
summary = "A Christmas kart racer compiled to WebAssembly. You never have to race: the server replays your input log, and the replayer frees the arena holding its own frame-step function pointer."
slug = 'day-10-frost-sprint'
draft = false

categories = ['writeups']
series = ['Advent of Pwn 2026']
tags = ['ctf', 'pwn.college', 'advent-of-pwn', 'writeup', 'webassembly', 'wasm', 'use-after-free', 'nodejs', 'type-confusion', 'game-hacking']

day = 10
status = 'Solved'
difficulty = 'Hard'
platform = 'pwn.college'
challenge_class = 'web / WebAssembly replay use-after-free'

ShowReadingTime = true
ShowWordCount = true
showtoc = true
tocopen = true
+++

> "Win all six Adventure races in a row, one on each track at Naughty difficulty, and Santa
> will hand over the flag. Be warned: Krampus has some tricks up his sleeve for the last course."
>
> "The judges keep a **heap** of race records for the replay. On this **freeway**, look back:
> what left the track may still be going round and round."

A Christmas kart racer compiled to WebAssembly. You never have to race. The server
re-simulates your input log server side, and the replayer has a use-after-free that hands
you the frame-step function pointer.

## 1. Shape of the thing: the server re-simulates your input log

`/challenge/server.mjs` is a small Node HTTP server:

- `POST /api/adventure/race` issues a race: random 16-byte id, random seed, map index,
  track from `ORDER = [1, 0, 2, 4, 5, 3]`, difficulty 2 (Naughty).
- `POST /api/adventure/finish` takes a gzipped input log, validates its header, then
  replays it inside a worker by calling `fs_replay` in `core.wasm`.
- Win six in a row, with the right map order and no forfeits, and `status()` returns the flag.

The log is a 64-byte header plus 32-byte records, one per 1/120 s physics step. The header
check is strict (magic `FSRP`, version 2, race id, map, track, body, level, reserved zeroes),
and there is an anti-turbo rule: `elapsed >= steps * (1000/120)`.

Winning means `fs_replay` returns `status == 1 && place == 1`.

Worth noting for later: the verdict's `desync` flag (step count and state hash not matching
what the client claimed) is only ever reported on the **losing** path. On a win the server
never looks at it.

## 2. The bug: a dangling replay_ctl over a recycled bump arena

`src/core/replay.c`. Inputs are replayed through a function pointer kept in a bump arena:

```c
typedef struct { FrameStep step; } FrameCtl;
typedef struct { uint8_t *slab; uint32_t off; } Arena;

static Arena replay_arena;
static FrameCtl *replay_ctl;

static void *replay_slot(Arena *a, uint32_t n)
{
    uint32_t at = (a->off + (REPLAY_ALIGN - 1u)) & ~(REPLAY_ALIGN - 1u);
    if (a->slab == NULL || at + n > REPLAY_SLAB) {
        MemFree(a->slab);
        a->slab = MemAlloc(REPLAY_SLAB);
        at = 0;
    }
    a->off = at + n;
    return a->slab + at;
}
```

`replay_begin` takes the first slot for the control block:

```c
replay_ctl = replay_slot(&replay_arena, sizeof *replay_ctl);   /* slab + 0 */
replay_ctl->step = step_run;
```

and every step that asks to look back parks a copy of its record in the same arena:

```c
if (in.look_back && !in.item_back) {
    memcpy(replay_slot(&replay_arena, REPLAY_REC), rec, REPLAY_REC);
}
replay_ctl->step(&replay_race, &in, RACE_STEP);
```

When the slab fills, `replay_slot` frees it and allocates a fresh one, resetting `at` to 0.
Nobody tells `replay_ctl`. It is a dangling pointer into the old block, and dlmalloc hands
the same 512-byte chunk straight back, so `replay_ctl` now aliases **offset 0 of the new
slab**, which is exactly where the next record gets written.

That record is attacker data, and the memcpy happens *before* the call. So the record that
triggers the recycle sets `FrameCtl.step` to its own first four bytes and is then called
through.

Slot arithmetic: the control block leaves `off = 4`, each record rounds up to a 32-byte
boundary, so record *i* sits at `32 * i`. Record 16 wants `at = 512`, `512 + 32 > 512`,
so **the 16th logged record is the one that lands on the function pointer**.

## 3. Past the validator: a float range check is not an index check

Record bytes 0 to 3 are the steering axis, and `replay_decode` validates it:

```c
in->steer = replay_f32(rec);
ok = replay_in(in->steer, -1.0f, 1.0f) && ...
```

A float filter, not an integer one. In Wasm a function pointer is a table index, i.e. a
small integer, and a small integer read as a float is a positive denormal: `3` is about
4.2e-45, comfortably inside [-1, 1]. The check passes and the index goes through untouched.

Wasm `call_indirect` still type-checks, so the target must be `void (Race *, const
SleighInput *, float)`. Two functions in the binary have that type, and the second one is
the prize:

```c
static void step_win(Race *r, const SleighInput *in, float dt)
{
    r->racer[0].finished = true;
    r->racer[0].place = 1;
    r->racer[0].finish_time = r->time;
}
```

It exists so the replay can idle after the player crosses the line. Called early, it simply
declares you the winner.

![step_run and step_win: same type signature, same table, one index apart](/writeups/pwn-college/advent-of-pwn-2026/step-pointing.webp)


## 4. Finding the index offline, using the judge's own module

No guessing needed: `server.mjs` exports `instantiate`, so the judge can be driven offline
on the challenge box with the same glue and the same module (`src/h.mjs`).

`src/find_slab.mjs` replays 15 look-back records (one short of the recycle), scans linear
memory for the copies, walks back 32 bytes to the slab base and reads word 0:

```
slab base 2141488  first slab rec 2141520  count 15
-8:0 -4:523 0:2 4:0 8:0 ...
```

`step_run` is table index 2. `src/find_step_win.mjs` then walks the neighbourhood with a
full 16-record log, every index but two trapping on a signature mismatch:

```
0 TRAP null function or function signature mismatch
1 TRAP null function or function signature mismatch
2 {"status":2,"place":7,...}        <- step_run, the honest one
3 {"status":1,"place":1,...}        <- step_win
4 TRAP ...
```

`src/allmaps.mjs` confirms all six maps, storm finale included, with status 1 and place 1.

## 5. The exploit: sixteen records, and the last lands on offset 0

`src/pwn.mjs`, run on the challenge box against `localhost:80`:

1. Issue a race, keep id, map, track, seed, body.
2. Build 16 records. Fifteen are empty except `rec[29] = 0x80` (`look_back` set,
   `item_back` clear). The sixteenth is the same with bytes 0 to 3 set to table index 3.
3. Replay it locally first, to read back the state hash and place, so the submitted header
   matches and the judge reports no desync. Cosmetic, since a win is never checked for it.
4. Build the header, gzip, sleep 400 ms to clear the `16 * 8.33 ms` anti-turbo floor, POST
   to `/api/adventure/finish` with the `x-race` header.
5. Repeat six times, honouring the one-race-a-second gate.

Six races, 16 physics steps each, about ten seconds of wall clock:

```
map 1/6 track 1 seed  983131307 -> {"status":1,"place":1,"time":0,"gap":137.67,"steps":16}
   verdict {"result":"won","map":1,"of":6,...}
...
map 6/6 track 3 seed 2445332034 -> {"status":1,"place":1,"time":0,"gap":134.32,"steps":16}
   verdict {"result":"won","map":6,"of":6,...,"flag":"pwn.college{...}"}
```

Every race finishes at `time: 0`, roughly 130 seconds ahead of second place. Krampus's
storm on the final course never gets a chance to run.

## 6. What was supposed to stop me

| Guard | Why it did not |
|---|---|
| Server-side replay of every input log | The replayer itself was the vulnerable code |
| Strict 64-byte header check | Header is easy to write correctly; it never looks at behaviour |
| `elapsed >= steps * 8.33 ms` anti-turbo | A 16-step log only needs 133 ms of wall clock |
| Input range validation on every axis | Validated as a float; a table index is a legal denormal |
| Wasm `call_indirect` type checking | `step_win` has the same signature as `step_run` |
| State hash and step count (desync) | Only reported on a loss, ignored on a win |
| Naughty AI plus a storm on the finale | The physics never run; the win is declared directly |
| 128 MB / 60 s worker sandbox | Not needed, the exploit is 16 steps long |

## 7. Fix

Make the arena own the pointer instead of handing out a raw alias, or simply refuse to
recycle: the control block is not a scratch slot. Minimal version, keep the control block
out of the arena entirely:

```c
static FrameCtl replay_ctl_storage;
static FrameCtl *replay_ctl = &replay_ctl_storage;
```

Better still, do not store a frame-step function pointer in the same memory that replay
input is copied into. Code pointers in a Wasm linear-memory heap next to attacker data are
only one off-by-one away from being an indirect-call primitive, as here.

## Files

- `src/h.mjs` harness: instantiates the judge's own module, builds records, calls `fs_replay`
- `src/find_slab.mjs` locates the arena slab and reads `step_run`'s table index
- `src/find_step_win.mjs` walks nearby indices to find `step_win`
- `src/allmaps.mjs` verifies the win on all six maps and seeds
- `src/pwn.mjs` the six-race exploit, end to end
- `challenge/` the challenge sources as shipped, minus the two wasm blobs and the audio data

