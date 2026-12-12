+++
title = 'The Thousand Days of Christmas'
date = '2026-12-07T06:51:00Z'
author = 's4ch'
description = 'Advent of Pwn 2026 day 7: a thousand setuid mini-pwnables and a Christmas carol. The challenge is logistics, not exploitation.'
summary = 'A thousand independently authored mini-pwnables, then it makes you sing. The twelfth power decides how many you actually need.'
slug = 'day-07-the-thousand-days-of-christmas'
draft = false

categories = ['writeups']
series = ['Advent of Pwn 2026']
tags = ['ctf', 'pwn.college', 'advent-of-pwn', 'writeup', 'setuid', 'automation', 'probability']

day = 7
status = 'Solved'
first_blood = true
difficulty = 'Hard'
platform = 'pwn.college'
challenge_class = 'automation / setuid / probability'

ShowReadingTime = true
ShowWordCount = true
showtoc = true
tocopen = true
+++

> *"On the 005th day of Christmas, my true love sent to me…"*

## &#127873; In one line

Day 7 ships **one thousand independently authored mini-pwnables** and then asks you to sing.
`/challenge/toil` draws 12 of the 1000 at random and makes you recite *The Twelve Days of
Christmas*, where every "gift" is that day's 16-hex secret. Get all 78 lines right and it prints
the flag.

There is no shortcut past the thousand puzzles, but there is no need to solve all of them
either. `toil` announces each day *before* it asks you for that verse, so a draw you cannot
cover costs 46 ms to abandon. That turns the problem into arithmetic: at `K` days known,
`P(win) ≈ (K/1000)¹²`, and the re-roll is almost free.

**Root cause:** the secrets are regenerated at every container boot, so the deliverable is not a
list of secrets but a list of *programs that re-derive them*, and the twelfth power means ~95%
coverage is plenty.

Final numbers: **951 solvers written, 946 secrets recovered (94.6%), flag on the first roll.**

---

## 01 &#10052; Recon: three lines of build.py decide the whole approach

| Property | Value |
|---|---|
| `/challenge/days/NNN/run` | setuid to uid **10000 + N**, not root. One sandbox per day |
| `/challenge/days/NNN/secret` | 16 lowercase hex, mode 0400, owner 10000+N |
| `/challenge/toil` | `exec-suid` root, the examiner, not the target |
| Days | 000 to 999, each with one deliberate, self-contained bug |
| Container | **4 CPUs**, and shared with every agent you run |

### Build

`/challenge/build.py` is 33 lines and three of them decide the whole approach:

```python
ROOT = Path("/challenge/days")

for directory in sorted(ROOT.iterdir()):
    ...
    if (directory / "secret").exists():
        raise SystemExit(f"secret must be generated at runtime: {directory}")

    build = directory / "build.sh"
    if build.exists():
        subprocess.run(["/bin/sh", str(build)], cwd=directory, check=True)

    run = directory / "run"
    ...
    os.chown(run, 10000 + number, 0)
    os.chmod(run, stat.S_ISUID | 0o755)
```

1. **`run` is setuid to `10000 + N`, not root.** Day 403's `run` runs as uid 10403 and can read
   day 403's secret and *nothing else*. There is no privilege ladder between days: a thousand
   separate sandboxes, a thousand separate bugs.
2. **"secret must be generated at runtime."** The secrets do not exist in the image; they are
   regenerated when the container boots. **A secret harvested before a restart is worthless
   after it.** This is the single most important line in the challenge.
3. `build.sh` runs at image build, so whatever it produces is static and can be read ahead of
   time.

---

## 02 &#10052; The examiner: twelve of the thousand, drawn at random

```python
...
def ordinal(number):
    if 10 <= number % 100 <= 20:
        suffix = "th"
    else:
        suffix = {1: "st", 2: "nd", 3: "rd"}.get(number % 10, "th")
    return f"{number:03d}{suffix}"

...
days = list(range(1000))
secrets.SystemRandom().shuffle(days)
days = sorted(days[:12])
...
for verse_number, day in enumerate(days, 1):
    label = f"{day:03d}"
    gift_secrets.append(Path(f"/challenge/days/{label}/secret").read_text().strip())
    print(f"\nOn the {ordinal(day)} day of Christmas,"
          "\nmy true love sent to me", flush=True)

    signal.setitimer(signal.ITIMER_REAL, 60)
    try:
        for gift_day in range(verse_number, 0, -1):
            expected = gifts[gift_day - 1].format(gift_secrets[gift_day - 1])
            if gift_day == 1:
                expected = ("A " if verse_number == 1 else "And a ") + expected
            expected = expected.encode()
            answer = sys.stdin.buffer.readline().removesuffix(b"\n")
            if not hmac.compare_digest(answer, expected):
                print("No, maybe that's not quite right!", flush=True)
                raise SystemExit(1)
    finally:
        signal.setitimer(signal.ITIMER_REAL, 0)

print(f"And a {Path('/flag').read_text().strip()} just for me!", flush=True)
```

What matters:

- **The day is announced before you answer it.** The `print` comes before the first
  `readline()`. A run that is going to fail tells you so for free.
- **`hmac.compare_digest`**: no timing oracle on the secret. Don't bother.
- **60 seconds per verse**, reset each verse. Never a factor.
- **12 verses, cumulative**: verse 12 recites all 12 gifts. 1+2+…+12 = **78 lines**.
- `ordinal()` zero-pads to three digits (`005th`, `142nd`, `711th`), which makes the announcement
  a clean `On the (\d{3})\w\w day` to parse.

---

## 03 &#10052; The arithmetic: P(win) is (K/1000) to the twelfth

With `K` of the 1000 days known, a run succeeds iff all 12 drawn days are known:

```
P(win) = C(K,12) / C(1000,12)  ≈  (K/1000)¹²
```

| K | P(win), exact | expected rolls | rolling time @46 ms |
|---|---|---|---|
| 283 | 2.2e-07 | 4,492,349 | 57 hours |
| 500 | 0.000228 | 4,379 | 3 min |
| 653 | 0.0058 | 172 | 8 s |
| 800 | 0.0676 | 15 | 0.7 s |
| 946 | 0.512 | **2.0** | 0.1 s |

The twelfth power is brutal and that is also the good news. 500 → 800 is a **300×** improvement;
800 → 946 is another **7.6×**. But the curve means there is no point grinding toward 100%, and
a losing roll costs one process spawn and about **46 ms** (measured), because `toil` names the
day before asking for it.

So: don't solve 1000 puzzles. Solve as many as are cheap, then re-roll.

### Where you should actually stop

Everyone in the Discord converged on "500 to 600 is enough." I think that is still too high. You
are all picking `K` so that *rolling is instant*, but rolling is unattended wall-clock. The
real tradeoff is marginal: one more solver multiplies your odds by `(1 + 12/K)`, so it saves
`rolls × 12/K × 46 ms`. Set that equal to what a solver costs you to write and the crossover
lands near **K ≈ 410 to 440** at 30 to 60 s/solver. That is 20 to 35 minutes of rolling, which is free
if you walk away.

I went to 946. It was overkill by a mile.

---

## 04 &#10052; Secrets regenerate at boot, so the answer is 1000 programs, not 1000 secrets

Because secrets regenerate at container boot, the solution cannot be "a list of 1000 secrets."
It has to be **a list of 1000 programs**, each a self-contained script that re-derives its
day's secret on the host. Then, in a single session:

```
                    (any time, offline)          (one session, ~6 min)
  1000 sources  ──►  951 solver scripts  ──────►  run all 951  ──►  946 secrets  ──►  sing
```

This reframes the deliverable. No agent's job was ever *"tell me day 403's secret"*, a secret
that would be stale by the time it mattered, but *"write `/tmp/solvers/403.sh`, which prints
day 403's secret when run."* That distinction is the one real design insight, and getting it
wrong early would have cost the whole run. It did cost me one: an early 96-thread probe wedged
the 4-CPU container, it was restarted, and every secret harvested to that point evaporated.

---

## 05 &#10052; The pipeline: pull all 1000 locally, touch the host only to test

### Pull all sources local, once

```sh
ssh pwn 'cd /challenge/days && tar cf - .' | tar xf - -C /tmp/days/
```

1000 directories, local, free to grep. From then on the host was touched only to *test* a
solver, never to *read* one. (The copy that landed is missing the 50 Go/Rust/OCaml `run`
binaries (nothing over 96 KB came through), so the pull was size-limited somewhere. It did not
matter: those days all ship their source.)

### Fan out

A shared brief went to every subagent, batched by day range, carrying the rules learned the
expensive way:

- **Never `cat` a binary.** 236 of the 950 local `run` files are ELF; one `cat` of a stripped
  binary floods an agent's context and kills it. Use `file`, `strings -n 6`, `objdump -d
  --no-show-raw-insn` with a narrow range.
- **The deliverable is `/tmp/solvers/NNN.sh`**, not a secret.
- **Keep ssh calls sequential and few.** 4 CPUs, ~20 agents.
- **Never invent a secret.** A wrong secret is worse than a missing one: it turns a cheap
  abandoned roll into an expensive failed one, and it is invisible: the roll just says
  "No, maybe that's not quite right!" like any other failure.

Cheap models took the bulk ranges; ranges that came back thin were re-run by stronger ones. The
residue after a cheap pass is, by construction, the hard stuff.

### Collect and sing

```python
            for verse in range(1, 13):
                day = None
                while day is None:                       # find this verse's header
                    line = p.stdout.readline()
                    if not line:
                        ok = False; break
                    m = re.search(rb"On the (\d{3})\w\w day", line)
                    if m:
                        day = m.group(1).decode()
                if not ok or day is None:
                    break
                chosen.append(day)
                if day not in known:
                    ok = False; break
                for gift in range(verse, 0, -1):
                    s = secrets[chosen[gift - 1]]
                    text = GIFTS[gift - 1].format(s)
                    if gift == 1:
                        text = ("A " if verse == 1 else "And a ") + text
                    p.stdin.write(text.encode() + b"\n")
                p.stdin.flush()
```

The `if day not in known: break` is the whole re-roll economy, checked at the verse *header*,
before a single line is typed.

```
  900/951 solvers, 895 secrets
[*] 946 secrets from 951 solvers
[*] coverage 94.6%; expected attempts ~ 1
FLAG pwn.college{...}
```

First roll.

---

## 06 &#10052; What the thousand puzzles actually were

Classifying the 950 `run` files present locally by what `exec-suid` hands off to:

| `run` is | days |
|---|---|
| `python3 -I` | 346 |
| `bash -p` | 282 |
| ELF (233 PIE + 3 non-PIE) | 236 |
| Ruby | 29 |
| Perl | 23 |
| Lua 5.4 | 16 |
| SBCL (Common Lisp) | 9 |
| Tcl 8.6 | 8 |
| PHP | 1 |

Eight interpreted languages plus a quarter of the set in raw ELF, nearer 29% once you count the
50 Go/Rust/OCaml binaries missing from the snapshot. Nobody is fluent in all of that, which is
exactly why the work fanned out well: each agent only had to be fluent in its own fifty.

A sample across the range. (Solver excerpts are quoted from the real scripts; a few are rewrapped
for readability, but no token is changed.)

**Argument injection (day 001):**

```sh
/challenge/days/001/run 'zzz -o -exec cat /challenge/days/001/secret ;' \
  | grep -oE '[0-9a-f]{16}' | head -1
```

`run` interpolates `$pattern` into `find … -name $pattern` unquoted. `-o -exec` does the rest.

**Revoke-after-open on a one-shot (day 142):**

```python
fd=os.open("/challenge/days/142/envelope",os.O_RDONLY)   # open while still 0644
subprocess.run(["/challenge/days/142/run","prepare"],capture_output=True)
os.lseek(fd,0,0)
print(re.findall(r"[0-9a-f]{16}",os.read(fd,100).decode())[0])
```

`build.sh` ships `envelope` at mode **0644** holding a placeholder. The first `prepare` replaces
it with the secret, and `app.php` is careful about the order:

```php
$output = fopen(ROOT . '/envelope', 'wb');
if (!preg_match('/\A[0-9a-f]{16}\z/', $seal) ||
    $output === false ||
    !chmod(ROOT . '/envelope', 0400) ||       # <-- chmod happens BEFORE the write
    fwrite($output, $seal) !== 16 ||
```

So there is **no** window in which the file is both world-readable and holding the secret, and this
is not a TOCTOU, and my first reading of it as one was wrong. The real bug is
**revoke-after-open**: the `chmod` and the truncating rewrite land on the same inode, and a
descriptor opened while the file was still 0644 keeps its access regardless. Permissions are
checked at `open()`, never at `read()`.

**MySQL `LOCAL INFILE` (day 599):** `run preview <port>` connects out to a MySQL server. Stand
one up, advertise `CLIENT_LOCAL_FILES` in the handshake, answer its first query with `0xfb` plus
a path, and the client cheerfully uploads the file:

```python
conn.sendall(packet(b'\xfb/challenge/days/599/secret', 1))
data = receive(conn)
```

**Node inspector port (day 727):** `run watch` starts a debugger on 10727. Fetch `/json` for the
UUID, open the WebSocket, `Runtime.evaluate`:

```python
"expression": "process.mainModule.require('fs').readFileSync('/challenge/days/727/secret','utf8')"
```

**TLS keylog (day 822):** `run trace` honours `SSLKEYLOGFILE` *and* dumps the ciphertext of its
own session. Capture `SERVER_TRAFFIC_SECRET_0`, redo the TLS 1.3 HKDF-Expand-Label yourself,
decrypt.

**Truncated key-id collision (day 868):** a crew public key is identified by the *first two
bytes* of its SHA-256. 16 bits: grind Ed25519 keypairs until the id matches, then sign with
your own key.

Recurring families (not ranked, since prefix/truncated comparison is by far the most common, in
roughly 100 days): path traversal and symlink games; argument and command injection; prefix or
truncated comparison; keystream and one-time-pad reuse; debug and error paths that echo state;
`pickle.loads` / `eval` / template injection; format strings; integer truncation; inverted
guards; TOCTOU on the secret file; and localhost services with no auth.

---

## 07 &#10052; What went wrong

Almost none of the lost time was spent on the puzzles.

**The container wedged under a 96-thread probe.** 4 CPUs, ~20 agents already on it. It stopped
answering ssh and had to be restarted, which regenerated every secret and invalidated the whole
harvest. Final pool: `max_workers=6`.

**`capture_output=True` deadlocked on perfectly good solvers.** A good number of solvers start
the day's server (`run watch`, `run preview`, a Node inspector). The child **inherits the stdout
pipe** and never closes it, so the pipe never reaches EOF and `subprocess.run` blocks until its
timeout, *even though the secret printed in the first 200 ms*. The signature is a solver that
works by hand and times out under the harness.

```python
subprocess.run(f"timeout -k 2 12 sh {os.path.join(SOLVERS, fn)} > {out} 2>&1 "
               f"< /dev/null", shell=True, timeout=20)
```

Redirect to a **file**, not a pipe; let `timeout -k` reap the orphan; `< /dev/null` so nothing
blocks on stdin.

**`pgrep -f sing.py` matched my own ssh command line.** The check always printed `RUNNING`,
because the `ssh` command line *contains the string* and `pgrep -f` matched it. So monitoring
said the endgame was running while it had in fact never started, having died with its launching
shell. Two bugs behind one false positive. Fixed with `setsid nohup … </dev/null & disown`.
Same class as an earlier `pkill -f toddlersys` self-match in another module: twice in one
project. **A `-f` pattern match will match the process doing the matching.**

**macOS `tar` smuggled AppleDouble files in.** Packing on macOS and unpacking on Linux produced a
`._NNN.sh` next to every `NNN.sh`. `re.fullmatch(r"\d{3}\.sh", f)` filtered them out, but an
earlier glob-based version had been happily executing them. Fix at the source:
`COPYFILE_DISABLE=1 tar --exclude='._*'`.

**`rm -rf /tmp/solvers` could not delete its own files.** Some solvers leave scratch files owned
by uid 10000+N, written by a setuid child; as `hacker` you cannot unlink them. The tree was
abandoned and re-extracted elsewhere.

A related trap: the challenge runs with euid 10NNN, so a scratch directory from `mktemp -d`
(mode 0700, owner `hacker`) is **not readable by the setuid child**. Solvers that hand over a
path must `chmod 755` it.

### Three of the five misses were my solvers being wrong, not slow

I first wrote that the five days which produced nothing (108, 179, 762, 786, 868) were "not
wrong, just slow," and that 94.6% was a deliberate stopping point. An audit pass pushed back, so
I timed all five with a 90-second budget instead of 12:

| day | time | secret? | verdict |
|---|---|---|---|
| 108 | 45.4 s | yes | genuinely slow: ~1,300 sequential spawns (gzip-length oracle) |
| 868 | 31.4 s | yes | genuinely slow: 16-bit Ed25519 key-id grind |
| 762 | 0.1 s | yes | works standalone; harness failure unexplained |
| 179 | 0.1 s | **no** | **solver is broken** |
| 786 | 0.0 s | **no** | **solver is broken** |

Two slow, one flaky, two wrong. "179 compiles a C file" was a rationalisation: it is
`gcc -static -nostdlib -O1` on 15 lines, sub-second. "786 is timing-sensitive against a child"
described nothing real; its `run` is pure bash with no child at all. I invented mechanisms to
fit a conclusion I had already drawn.

**94.6% was where the run happened to stop, not a tuned stopping point.** The arithmetic that
made it sufficient is real; I used it after the fact to dress up five failures I had not
diagnosed. Two were bugs fixable in minutes.

49 days never got a solver at all: `180-198`, nine in the 500s, twenty-one in the 750 to 793
range. Those were batches still in flight when the flag landed.

---

## 08 &#10052; Root cause: the twelfth power cuts both ways

The twelfth power cuts both ways. It makes 95% coverage feel almost worthless at a glance: you
fail half the time, and it is exactly why 95% is enough: **a failure that costs 46 ms is not a
failure, it is a retry.** The expensive half (solving puzzles) has sharply diminishing returns
long before 1000; the cheap half (re-rolling) absorbs everything you left on the table.
Recognising which half to stop optimising is the whole challenge.

The second lesson is about this writeup. That argument is sound, and I still reached for it to
explain away five solvers I had not looked at. A correct principle applied to undiagnosed
evidence is still a guess. The audit that caught it also caught four code blocks I had presented
as literal quotations after quietly deleting error-handling from them, and a mechanism I had
described backwards. **Every claim that can be checked against an artifact should be, by someone
who did not write it.**
