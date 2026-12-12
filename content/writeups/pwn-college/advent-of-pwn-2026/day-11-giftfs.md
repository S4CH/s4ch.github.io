+++
title = "GiftFS"
date = '2026-12-11T01:00:00Z'
author = 's4ch'
description = "Advent of Pwn 2026 day 11: GiftFS, a pwn.college writeup."
summary = "A FUSE filesystem gates every read on a textbook RSA signature over a 64-bit gift id. Santa signs any gift that is not addressed to me, and unpadded signatures multiply, so a sleighful of them becomes the one I was refused."
slug = 'day-11-giftfs'
draft = false

categories = ['writeups']
series = ['Advent of Pwn 2026']
tags = ['ctf', 'pwn.college', 'advent-of-pwn', 'writeup', 'rsa', 'cryptography', 'signature-forgery', 'index-calculus', 'fuse', 'filesystem', 'access-control']

day = 11
status = 'Solved'
difficulty = 'Hard'
platform = 'pwn.college'
challenge_class = 'filesystem / RSA signature forgery'

ShowReadingTime = true
ShowWordCount = true
showtoc = true
tocopen = true
+++

> *"After a few gifts went missing last Christmas, Santa spent the year tightening the
> workshop's access control policy. Elves need to work on gifts destined for anyone, but they
> must never take home a gift addressed to someone else."*
>
> *"Santa won't sign a gift addressed to you, but he'll sign as many gifts for others as you
> can make. The elves whisper that the right signatures have a way of multiplying. Perhaps a
> whole sleighful of gifts could get you closer to the one you want."*

Santa spent a year tightening the policy. Every signature he issued was for a gift that was
genuinely not mine. The policy is only broken by their product, and nothing in the workshop
ever sees the product.

---

## The short version

`/challenge/gifts` is a FUSE filesystem written in Python. Every file in it is a *gift* with a
recipient (a uid) and a 64-bit *id* derived from its contents, its recipient and its name. A
*wrapped* gift is mode `0400` and can be read only by its recipient, and only if it carries a
valid RSA signature over that id. The flag is a wrapped gift addressed to root. I am uid 1000.

The policy has three holes:

1. The wrap is a mode bit, and `setattr` guards chown and truncate on a wrapped gift but not
   chmod. `chmod 0222` unwraps the flag.
2. The mount drops `default_permissions`, and `setattr` never asks who is calling. I can chown
   the unwrapped flag to myself.
3. Santa refuses to sign a gift addressed to the caller, and happily signs every other gift. An
   empty gift chowned to root and chmodded `0400` comes back with a fresh signature in about
   40 milliseconds, as many times as I want.

The signatures are textbook RSA, no padding, so they multiply. The third hole is therefore not
a leak of one signature, it is a signing oracle. I ground out 564 gift names whose ids factor
entirely over the primes below 4096, had Santa sign all 564, renamed the flag 5458 times until
its own id was smooth too, and solved one linear system mod 65537. The product of those
signatures, with a correction term divided out, is a valid signature on the flag's id.

**Root cause:** a filesystem that decides who may read a gift from data the caller can edit,
and a signing rule that looks only at the recipient field rather than at what the signature is
worth once it is multiplied by 563 others.

## The gift model

| Thing | Rule |
|---|---|
| gift id | `sha256(sha256(contents).hex + "\n" + recipient + "\n" + label + "\n")[:8]`, so under 2^64 |
| wrapped | mode `0400`, readable by the recipient only, and only when the signature verifies |
| unwrapped | mode `0222`, writable by anyone, unreadable by everyone |
| signature | `id^d mod N`, RSA-2048, `e = 65537`, **no padding**, key generated per mount |
| `user.giftfs.gift_id` | readable on any gift, by anyone |
| `user.giftfs.signature` | readable on any gift, by anyone |
| `user.giftfs.N`, `.e` | readable on the mount root |

The verifier is exactly what it looks like:

```python
def valid_signature(identifier, signature, modulus):
    return (identifier >= 2 and signature is not None
            and 0 <= signature < modulus
            and pow(signature, PUBLIC_EXPONENT, modulus) == identifier)
```

and `read` is honest about the rest:

```python
if not gift.wrapped or gift.recipient != uid or not self._valid(gift):
    raise pyfuse3.FUSEError(errno.EACCES)
```

So there is no way around the crypto. To read the flag I need a gift whose recipient is 1000,
whose mode is `0400`, and whose signature verifies against its current id. The id commits to
the recipient, so no signature Santa hands me is directly reusable.

One mount option matters more than any of this:

```python
options.discard("default_permissions")
options.add("allow_other")
```

Without `default_permissions` the kernel does no ownership checks at all. Every decision is the
filesystem's own, and the filesystem only ever checks `ctx.uid` in `open`, `read` and one branch
of `setattr`. Not in chmod. Not in chown. Not in rename.

## Hole 1: the wrap is only a mode bit

`setattr` is where the policy lives, and this is the guard:

```python
if (fields.update_uid or fields.update_size) and gift.wrapped:
    raise pyfuse3.FUSEError(errno.EPERM)
```

Chown and truncate are blocked on a wrapped gift. Chmod is not in that list. So:

```console
$ chmod 222 /challenge/gifts/flag
```

The flag is now unwrapped. Note what the code does *not* do on the way out: the re-signing
branch only runs when the new mode is `0400`, so going the other way leaves `gift.signature`
exactly as it was. The flag keeps its original, still valid, root signature. That turns out not
to help, but it shows how little state actually changes.

## Hole 2: nobody checks who is calling

```console
$ chown 1000 /challenge/gifts/flag
```

`setattr` accepts it. The only validation is that the new uid is 0 or 1000. The flag is now a
gift addressed to me, 58 bytes long, mode `0222`, contents I still cannot read.

The naive finish is to wrap it again:

```console
$ chmod 400 /challenge/gifts/flag
chmod: changing permissions of '/challenge/gifts/flag': Operation not permitted
```

and that is where Santa's rule bites:

```python
if mode == WRAPPED_MODE:
    identifier = gift_id(contents, recipient, gift.name)
    if not valid_signature(identifier, signature, self.modulus):
        if recipient == ctx.uid:
            raise pyfuse3.FUSEError(errno.EPERM)
        ...
        signature = pow(identifier, self.private_exponent, self.modulus)
```

The id changed when the recipient changed, so the old signature no longer verifies, and the gift
is now addressed to me, so Santa will not sign it. Exactly the rule the challenge text
advertises.

Read that branch once more, though. The refusal sits *inside* `if not valid_signature(...)`. If
I turn up with a signature that already verifies, Santa never gets as far as caring who the gift
is for. I do not need Santa to sign the flag. I need to arrive holding the signature.

## Hole 3: Santa signs anything that is not mine

```python
import os
p = "/challenge/gifts/probe0"
os.close(os.open(p, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o222))
os.chown(p, 0, -1)       # addressed to root
os.chmod(p, 0o400)       # Santa signs it
os.getxattr(p, "user.giftfs.signature")
```

About 40 milliseconds per signature, no limit, and `setxattr` lets me put any integer I like on
an unwrapped gift as long as it is decimal and not longer than the modulus:

```python
async def setxattr(self, inode, name, value, ctx):
    if inode == ROOT_INODE or name != ATTR_SIGNATURE:
        raise pyfuse3.FUSEError(errno.EPERM)
    gift = self._gift(inode)
    if gift.wrapped:
        raise pyfuse3.FUSEError(errno.EPERM)
    ...
    gift.signature = int(value)
```

So the shape of the attack is set. Get a lot of signatures on ids of my choosing, combine them
into a signature on the flag's id, `setxattr` it, `chmod 0400`, read.

## The id is a dial, not a lock

Two things make the combining possible.

The first is that I never need to know the flag's contents. The id depends on them through a
hash I cannot invert, but `getxattr user.giftfs.gift_id` prints the answer. The filesystem
computes it for me on demand, for whatever the gift currently is.

The second is that the id depends on the label, and `rename` is unguarded on an unwrapped gift.
Every rename is a fresh 64-bit draw on the target id, at about 2 milliseconds a throw. The id is
not a fixed thing I have to attack. It is a dial I can keep turning until it lands somewhere
convenient.

Convenient means *smooth*: a product of small primes. I picked the 564 primes below 4096 as a
factor base and spun the dial until the id factored completely over them.

```
5458 renames, 10.4 seconds

T = 7703411626355058800
  = 2^4 * 5^2 * 37 * 107 * 367 * 1699 * 2591 * 3011
```

Eight distinct primes, largest 3011. The flag gift is now called `zq5457`, is addressed to me,
and has an id I can build out of other ids.

## Index calculus, mod 65537

Unpadded RSA is multiplicative: if `s1^e = x1` and `s2^e = x2` then `(s1*s2)^e = x1*x2`. The
usual move is to write the target as a product of values you can get signed. Here the target is
a product of primes, so I want signatures on the primes themselves, and Santa will not give me
those. He signs ids, and ids are hash outputs, not numbers I choose.

What I can do is grind. For an empty gift addressed to root, the id is

```
gift_id(b"", 0, label) = sha256(sha256(b"").hex + "\n0\n" + label + "\n")[:8]
```

which I can evaluate offline, millions of times, for labels I invent. Keep the smooth ones. On
this laptop, 36 million hashes over 12 cores took 16.7 seconds and produced 6487 smooth ids, a
rate of about one in 5550.

Each smooth id is a relation. Write `x_j = prod_k p_k^(v_jk)`, and Santa's signature `s_j`
satisfies `s_j^e = x_j`. I want coefficients `c_j` with

```
prod_j (s_j ^ c_j) ^ e  =  prod_k p_k ^ (sum_j c_j * v_jk)  =  T
```

Over the integers that is a hard constraint, because the exponents have to match exactly and the
`c_j` would have to be enormous. The trick that makes it easy is that **the factor base's e-th
powers are free**. The number `p^e` has a known e-th root: it is `p`. Nothing secret is
involved. So an exponent that overshoots by a multiple of `e` costs nothing, and the exponents
only have to match **mod e**:

```
sum_j c_j * v_jk  ==  t_k   (mod 65537)      for every prime p_k
```

That is a linear system over GF(65537) with 564 unknowns, and 65537 is prime, so the field is a
field and Gaussian elimination works. 564 independent relations are exactly enough, which is
what the challenge means by a whole sleighful. The first 564 smooth labels I tried were already
independent, so there was no need to collect spares.

Solve it, and the leftover is the correction:

```
w_k = (sum_j c_j * v_jk  -  t_k) / e

s = prod_j (s_j ^ c_j)  *  (prod_k p_k ^ w_k) ^ -1   mod N
```

`s^e = T`. No lattice, no LLL, no knowledge of `d`, and the modulus is never factored.

The forged signature uses 454 of the 564 signatures with nonzero exponents. Putting it on the
gift:

```python
os.setxattr("/challenge/gifts/zq5457", "user.giftfs.signature", str(s).encode())
os.chmod("/challenge/gifts/zq5457", 0o400)
print(open("/challenge/gifts/zq5457").read())
```

```
pwn.college{...}
```

The signature verifies, so Santa's "not addressed to you" refusal never fires, the gift wraps,
and `read` finds `gift.wrapped`, `gift.recipient == 1000` and a valid signature. All three
checks pass, honestly, with the flag addressed to me.

## By the numbers

| Step | Cost |
|---|---|
| hashes offline, 12 cores | 36 million, 16.7 s wall |
| smooth ids found | 6487, about 1 in 5550 |
| relations needed | 564, the primes below 4096 |
| rank of the first batch tried | 564 of 564, full |
| collecting all 564 signatures | 28 s |
| renames until the flag's id was smooth | 5458, 10.4 s |
| signatures with a nonzero exponent in the product | 454 |
| linear algebra mod 65537 | about 1 s |

Almost all of it is a laptop hashing. Total time on the box is under a minute.

## Full replay

```console
$ python3 grind.py 12 3000000 rels.txt        # smooth gift ids, offline
$ python3 linalg.py                           # 564 independent relations, inverse mod 65537
$ scp labels.txt pwn:/tmp/
$ ssh pwn python3 - < remote1.py > out1.txt   # 564 signatures, unwrap and chown the flag
$ ssh pwn python3 - < remote2.py > out2.txt   # rename until the flag's id is smooth
$ python3 forge.py                            # the forged signature
$ ssh pwn python3 -c '...setxattr; chmod 0400; read...'
```

Two things to keep in mind if you repeat it. The RSA key is generated in `GiftFS.__init__`, so
restarting the challenge between collecting signatures and forging throws the whole sleighful
away. And the mount keeps whatever an earlier session left behind: mine already held a couple of
hundred wrapped gifts named `t0` onward, which made the rename loop collide on `EEXIST` until I
switched prefixes.

## What was supposed to stop me

| Control | Why it failed |
|---|---|
| Wrapped gifts are mode `0400` and signature checked | the chmod that unwraps them was not in the guarded set |
| Only the recipient may read a gift | the recipient field is attacker controlled, and chown is unguarded |
| Santa never signs a gift addressed to you | checked only when the signature is invalid, so a forged one walks past it |
| The flag's contents are secret, so its id is unguessable | `getxattr` prints the id, and rename resamples it |
| RSA-2048 with a fresh key per mount | never attacked, 564 chosen signatures are enough without it |
| Signing one gift leaks one signature | unpadded RSA is multiplicative, so signatures compose |

The last two are the interesting pair. Every individual signature Santa issues is on a gift that
is genuinely not mine, so every single one of them is policy compliant. The policy is only
violated by the product, and nothing in the system ever sees the product.

## Fix

- Pad the signature. PSS, or any full domain hash, destroys the multiplicative structure that
  the whole attack stands on. A raw `pow(m, d, N)` over a 64-bit integer is not a signature
  scheme.
- Bind the signature to something the caller cannot edit. Signing a value derived from the name
  and the recipient means every chmod, chown and rename moves the goalposts, and the attacker
  gets to choose where they land.
- Check the caller on every mutating operation, not just on `open` and `read`. Keeping
  `default_permissions` would have done most of this for free.
- Treat "carries a valid signature" as a property to verify, never as the authorization to wrap.
  The recipient check belongs outside the `if not valid_signature(...)` branch.
- Do not publish `user.giftfs.gift_id` to callers who are not the recipient. The oracle that
  tells me when my dial has landed on a smooth number is the filesystem itself.

Third solve on the board, 37 minutes after first blood.
