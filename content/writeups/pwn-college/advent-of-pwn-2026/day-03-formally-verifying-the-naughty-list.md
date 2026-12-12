+++
title = 'Formally Verifying the Naughty List'
date = '2026-12-03T12:00:00Z'
author = 's4ch'
description = 'Advent of Pwn 2026 day 3: Formally Verifying the Naughty List, a pwn.college writeup.'
summary = "The proof checker is airtight. The specification is not: it constrains length, order and membership, but never multiplicity."
slug = 'day-03-formally-verifying-the-naughty-list'
draft = false

categories = ['writeups']
series = ['Advent of Pwn 2026']
tags = ['ctf', 'pwn.college', 'advent-of-pwn', 'writeup', 'lean', 'formal-verification', 'proof', 'specification']

day = 3
status = 'Solved'
difficulty = 'Medium'
platform = 'pwn.college'
challenge_class = 'formal methods / Lean 4'

ShowReadingTime = true
ShowWordCount = true
showtoc = true
tocopen = true
+++

> *"Santa is tired of checking his list twice. This year, he's formally verifying the naughty
> list instead. No more checking it twice."*

---

## The short version

Santa wrote down three rules a list-checking procedure has to obey, in Lean, and wants a machine
proof that some procedure obeys them. You're on the unchecked list. Anyone on the *checked* list
gets nothing. Hand in a proof and you get a present.

The obvious move on a proof challenge is to go looking for a hole in the proof checker: `sorry`,
a sneaky axiom, something unsound. Don't bother. The verifier is genuinely airtight and it is
not the target.

The target is the **specification**. Santa's three rules are: same length, sorted by day, and no
entries that weren't already on the list. Read those again and notice what's missing: nothing
says the output is a *permutation* of the input. Nothing forbids duplicates.

So my checking procedure takes the first entry on the list and repeats it to fill the whole
thing. Four entries in, four copies of Pip out. Same length ✓. Sorted, because every element is
identical ✓. Every output entry was already on the list, because they're all Pip ✓. And I'm not
on it.

That's a real, honest proof. No `sorry`. Only the three axioms Santa already trusts.

**Root cause:** the spec constrains length, order and membership, but never multiplicity, so a
procedure that deletes people by overwriting them with duplicates of someone else satisfies it.

---

## Reading the contract: length, order, membership

`NaughtyList.lean` is the whole game:

```lean
/-- Santa's three rules for checking any naughty list. -/
def NaughtyListSpec (checkList : List NaughtyEntry → List NaughtyEntry) : Prop :=
  ∀ list : List NaughtyEntry,
    -- Same size. Checking leaves the number of entries unchanged.
    (checkList list).length = list.length ∧
    -- Chronological order. Earlier mischief comes first.
    (checkList list).Pairwise (fun a b => a.day ≤ b.day) ∧
    -- No additions. Every checked entry was already on the list.
    (∀ entry, entry ∈ checkList list → entry ∈ list)
```

and the thing to prove:

```lean
/-- Santa gives no presents to children on the checked naughty list. Somehow, you need to get off it. -/
def NotNaughty : Prop :=
  ∃ checkList, NaughtyListSpec checkList ∧ yourNaughtyEntry ∉ checkList uncheckedNaughtyList
```

Note it's an `∃`. I don't have to prove anything about *Santa's* checker. I get to supply my
own, and I only have to show mine satisfies the three rules. The rules are universally quantified
over all lists, so it does have to be a genuinely general function, not a special case for this
one list.

The list itself:

```lean
def uncheckedNaughtyList : List NaughtyEntry :=
  [ { child := "Pip", day := 1 },
    { child := "Noor", day := 3 },
    { child := "Kit", day := 5 },
    yourNaughtyEntry ]
```

Four entries, already in chronological order, and I'm last at day 7.

---

## Checking the verifier first (and giving up on it)

My first instinct was that this is a proof-checker challenge, so I read `Verify.lean` looking for
the usual ways out. It's tight:

```lean
def trustedAxioms : List Name := [``propext, ``Quot.sound, ``Classical.choice]
```

```lean
  let axs <- (collectAxioms (m := CoreM) `not_naughty).toIO' context state
  let untrusted := axs.filter (fun a => !trustedAxioms.contains a)
  unless untrusted.isEmpty do
    throw <| IO.userError s!"Your proof rests on {untrusted.toList}. Santa only trusts {trustedAxioms}."
```

So `sorry` is out (`sorryAx` would show up), declaring your own axiom is out, and only the three
standard ones are allowed. It also pins the shape of what you hand in:

```lean
  unless ci matches .thmInfo _ && ci.levelParams.isEmpty && ci.type == mkConst `NotNaughty do
    throw <| IO.userError "Expected `theorem not_naughty : NotNaughty`."
```

And it doesn't trust your elaborated file at all: it exports your constants with `leanexport`,
replays them through the kernel against a *fresh* import of Santa's `NaughtyList`, and only then
looks for your theorem:

```lean
  let env <- importModules #[{ module := `NaughtyList }] {}
  let mut newConstants := {}
  for (name, ci) in exported.constMap do
    unless env.contains name do
      newConstants := newConstants.insert name ci
  let kenv <- env.toKernelEnv.replay newConstants
```

That `unless env.contains name` is doing real work. You can't redefine `NotNaughty` or
`uncheckedNaughtyList` to something convenient, because Santa's versions are already in the
environment and yours get dropped. The whole pipeline runs under three different uids via
`setpriv`, too.

So the proof checker is fine. Which, once I accepted it, pointed straight at the only other
thing in the room: the spec.

---

## The hole: the three rules let a checker swap entries, not just filter them

Three rules. Length, order, membership. Say them out loud as constraints on what a checker may do:

- it may **reorder** entries,
- it may **delete** entries, as long as it puts something back to keep the length,
- and anything it puts back has to have come from the original list.

Nothing says the multiset is preserved. Nothing says entries are distinct. "No additions" is
about *membership*, not *count*. `entry ∈ checkList list → entry ∈ list` is perfectly happy if
one entry appears four times and three others vanish.

So the checker that gets me off the list: take the head and replicate it.

```lean
def check (list : List NaughtyEntry) : List NaughtyEntry :=
  match list with
  | []      => []
  | x :: xs => List.replicate (x :: xs).length x
```

On Santa's list that returns `[Pip, Pip, Pip, Pip]`. Length 4 ✓. Pairwise sorted, trivially,
because `Pip.day ≤ Pip.day` ✓. Every element is Pip and Pip was on the list ✓. I'm gone.

And it's general: it works for *any* list, which is what the spec demands. The order property is
free precisely because every element is identical, so I never have to sort anything.

---

## Writing it: the proof the kernel accepts

```lean
theorem not_naughty : NotNaughty := by
  refine ⟨check, ?_, ?_⟩
  · intro list
    cases list with
    | nil => exact ⟨rfl, by simp [check], by simp [check]⟩
    | cons x xs =>
      refine ⟨?_, ?_, ?_⟩
      · simp [check]
      · simp [check]
      · intro entry h
        simp [check] at h
        subst h
        exact List.mem_cons_self
  · simp [check, uncheckedNaughtyList, yourNaughtyEntry]
```

The last line is the one that actually fires the payload: it computes `check uncheckedNaughtyList`
down to four copies of Pip and checks `yourNaughtyEntry ∉` that, by decision procedure.

**Three rounds of fighting `simp`, and all three were it being smarter than me.**

First attempt, I wrote out the Pairwise proof by hand:

```
exact List.pairwise_replicate.mpr (Or.inr (le_refl x.day))
```

and got `error: No goals to be solved`. `simp [check]` had already closed it. Deleted the line.

Second, for the membership goal I did `simp [check] at h` and then reached for
`List.eq_of_mem_replicate h`, and got a type mismatch saying `h : entry = x`. Again, `simp` had
already run the replicate lemma and reduced the hypothesis all the way to an equation. So the
lemma call was redundant; `subst h` was enough.

Third, `List.mem_cons_self _ _` failed with *"Function expected... but this term has type
`?m ∈ ?m :: ?m`"*. In Lean 4.36 core that lemma's arguments are implicit. Dropping the two
placeholders fixed it.

Nothing deep, but worth recording: on a toolchain you don't know well, write the goal, run
`simp`, and *then* see what's actually left. I wasted all three rounds by pre-writing proof terms
for goals that no longer existed. There's no Mathlib here either (Lean 4.36 core only), so it's
worth checking what you actually have before reaching for a familiar lemma name.

---

## Running it: the axiom line is the whole game

```
$ /challenge/verify ~/Sub.lean
The kernel accepts not_naughty. Axioms used: [propext, Classical.choice, Quot.sound]
You have escaped the naughty list!
pwn.college{...}
```

The axiom line is the part I like. The kernel replayed the proof and the only things it rests on
are the three Santa explicitly trusts. This isn't a verifier bypass. Santa's proof system did
its job perfectly and told the truth. He just asked it to prove the wrong statement.

---

## Root cause: a proof is only as good as the property it proves

**A proof is only as good as the property.** Everything downstream of `NaughtyListSpec` is
sound: the kernel is sound, the axiom audit is correct, the replay-against-trusted-definitions
dance is well built. And it all certifies a procedure that quietly deletes three children and
replaces them with four copies of a fourth. Formal verification moves the question from "is the
code right" to "is the spec right", and the second question doesn't have a machine to check it.

**The giveaway is the missing conjunct.** When you see a spec as a list of properties, read it
for what *isn't* there. Length, order and membership is a very natural-looking trio for a sorting
routine, and the instinct that it's complete is exactly the mistake. The real property Santa
wanted was `checkList list ~ list`, a permutation, which implies all three of his rules and
rules my checker out flat. One conjunct would have killed it.

**And when the hard part looks hard, check whether it's load-bearing.** I spent my first pass
reading `Verify.lean` for a soundness hole because that's where the complexity is: three uids,
kernel replay, axiom filtering. All that machinery is real, and all of it is beside the point.
The vulnerability was in the twelve-line file I'd skimmed as "the problem statement".

---

## Files

| path | what |
|---|---|
| `Sub.lean` | the submission: `check` plus the `not_naughty` proof |
| `src/NaughtyList.lean` | Santa's spec: the three rules, and the hole |
| `src/Verify.lean` | the verifier: kernel replay and axiom audit |
| `src/verify` | the setuid wrapper that drives it across three uids |
| `src/Example.lean` | the provided skeleton (identity check, two `sorry`s) |

Reproduce with `/challenge/verify Sub.lean`.
