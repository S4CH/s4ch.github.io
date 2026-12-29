---
title: "eBPF JIT Compiler Internals: Understanding Constant Blinding Implementation"
date: 2025-06-03T06:30:05Z
draft: false
lastmod: 2026-12-30T00:00:00+05:30
work: note
weight: 1
categories: ["research"]
tags: ["ebpf", "linux-kernel", "jit", "security-mechanisms", "reverse-engineering"]
summary: "How the eBPF JIT scrambles constants so the compiled kernel code is harder to predict."
related: ["/research/CVE-2026-23417"]
correction: |
  **Corrected 30 December 2026.** This article, first published on 3 June 2025, described several parts of constant blinding incorrectly, and presented illustrative code as kernel source. Those errors are mine. I've corrected the text against the Linux 5.15 and 6.15 source, and every listing now says where it comes from, or that it is an illustration.

  I've withdrawn the performance figures: the compilation times, the cache-miss increase, the code-size multiple and the runtime overhead. I can't support them with records, so please don't cite them.

  [What changed](#corrections) lists each correction. The [original version](https://github.com/S4CH/s4ch.github.io/blob/4d2f4075e0bd1f666eac266e5a182197997c8fc6/content/research/eBPF-JIT-compiler-internals-understanding-constant-blinding.md) remains in the site's public Git history.
---

![eBPF Logo](/EBPF_logo.png)

> **Disclaimer**: This research is conducted independently during my personal time as an open-source security researcher. The views and findings presented here are my own and do not represent or reflect the opinions of my current employer or any affiliated organizations.


## Introduction

eBPF has become ubiquitous in modern Linux systems, powering everything from network filtering to system observability tools. While the eBPF verifier gets most of the security attention, the Just-In-Time (JIT) compiler that translates eBPF bytecode to native machine instructions contains equally fascinating security mechanisms that deserve deeper analysis.

This post examines the internals of eBPF's constant blinding mechanism, a defense [introduced in Linux 4.7](https://git.kernel.org/stable/c/4f3446bb809f20ad56cadf712e6006815ae7a8f9) to mitigate JIT-spray style attacks. Constant blinding is a security mechanism that obfuscates constant values in eBPF programs by XORing them with random keys, so that attackers can't choose the bytes those constants put into JIT-compiled code. By reading the kernel source, we'll explore how this mitigation works, its implementation quirks, and what it costs.

Unlike many security features that are well-documented, constant blinding's implementation details are scattered across kernel commits and mailing list discussions. This analysis aims to consolidate that knowledge and provide insights into the engineering decisions that shaped this security mechanism.

Unless a passage says otherwise, everything here describes Linux 6.15, the current release when this was first published. Each listing starts with a comment that names its source, or says it is an illustration.

## Background: The JIT-Spray Threat Model

Before diving into constant blinding, it's worth understanding the threat it was designed to address. In a JIT-spray attack, the attacker fills a program with chosen constants. The JIT compiler copies those constants into executable kernel memory, inside ordinary instructions. If the attacker can then use a separate bug to send the CPU into the middle of one of those instructions, the bytes of the constant are decoded as instructions of their own.

The core insight is that eBPF immediate values (constants embedded in instructions) translate directly to native immediate values in the compiled output. For example:

```c
// Illustration. eBPF bytecode, using the kernel's macro names
BPF_MOV64_IMM(BPF_REG_0, 0x41424344)

// Illustration. x86-64 JIT output without blinding
mov eax, 0x41424344    // writing eax clears the upper half of rax
```

An attacker could embed specific immediate values that, when compiled, create useful instruction sequences. The 32-bit immediate `0x41424344` becomes the byte sequence `44 43 42 41` in little-endian x86-64 assembly, which could potentially be interpreted as different instructions if execution begins at an offset.

## Constant Blinding: Design and Implementation

### Core Algorithm

Constant blinding is implemented in [`kernel/bpf/core.c`](https://github.com/torvalds/linux/blob/v6.15/kernel/bpf/core.c#L1293), outside any one JIT compiler. `bpf_jit_blind_constants()` walks a copy of the BPF program, and `bpf_jit_blind_insn()` rewrites the kinds of instruction it has a case for, which covers most of those that carry a constant. The result is still BPF. The x86-64 JIT in `arch/x86/net/bpf_jit_comp.c` [calls it once](https://github.com/torvalds/linux/blob/v6.15/arch/x86/net/bpf_jit_comp.c#L3574), then compiles whatever comes back.

The core idea is elegantly simple: instead of leaving a constant in the instruction, load the constant XORed with a random key into a spare register, XOR the key back out, and use the register. Each rewritten instruction gets a new key. This is the case for 32-bit arithmetic:

```c
// Kernel source: kernel/bpf/core.c, Linux 6.15, bpf_jit_blind_insn()
*to++ = BPF_ALU32_IMM(BPF_MOV, BPF_REG_AX, imm_rnd ^ from->imm);
*to++ = BPF_ALU32_IMM(BPF_XOR, BPF_REG_AX, imm_rnd);
*to++ = BPF_ALU32_REG_OFF(from->code, from->dst_reg, BPF_REG_AX, from->off);
```

`BPF_REG_AX` is a register that BPF programs can't name. The x86-64 JIT maps it to `r10`. The 64-bit case is the same with `BPF_ALU64` macros, so the move from the earlier example becomes:

```asm
; Illustration. The key is made up.
mov r10d, 0x1a2b3c4d   ; 0x41424344 XORed with the key
xor r10, 0x5b697f09    ; XOR with the key gives 0x41424344 again
mov rax, r10
```

### When Blinding Is Enabled

The `bpf_jit_blinding_enabled()` function determines when constant blinding should be applied:

```c
// Kernel source: include/linux/filter.h, Linux 6.15 (comment removed)
static inline bool bpf_jit_blinding_enabled(struct bpf_prog *prog)
{
	if (!bpf_jit_is_ebpf())
		return false;
	if (!prog->jit_requested)
		return false;
	if (!bpf_jit_harden)
		return false;
	if (bpf_jit_harden == 1 && bpf_token_capable(prog->aux->token, CAP_BPF))
		return false;

	return true;
}
```

The key insight here is that blinding is controlled by the `bpf_jit_harden` sysctl, which has three possible values:

- `0`: No hardening (blinding disabled). This is the default.
- `1`: Hardening for unprivileged users only 
- `2`: Hardening for all users

This design reflects a performance vs. security tradeoff, and [the kernel documentation](https://docs.kernel.org/6.15/admin-guide/sysctl/net.html#bpf-jit-harden) says so. With `bpf_jit_harden=1`, a process with enough privilege is exempt. In Linux 6.15 that means `CAP_BPF` or `CAP_SYS_ADMIN` in the root user namespace. The check is written to accept a BPF token too, but it runs when the program is allocated, before a token is attached, so a token alone doesn't exempt a program. In [Linux 5.15](https://github.com/torvalds/linux/blob/v5.15/include/linux/filter.h#L1108) it meant `CAP_SYS_ADMIN` alone. With `bpf_jit_harden=2`, nobody is exempt.

### Randomness Source and Quality

In Linux 6.15 each key is one call to the kernel's random number generator, at the top of `bpf_jit_blind_insn()`:

```c
// Kernel source: kernel/bpf/core.c, Linux 6.15, bpf_jit_blind_insn()
u32 imm_rnd = get_random_u32();
```

[Linux 5.15](https://github.com/torvalds/linux/blob/v5.15/kernel/bpf/core.c#L961) calls `get_random_int()` in the same place. Neither version treats a key of zero specially. A zero key would leave that one constant as written, and it comes up with a probability of 1 in 2^32.

## JIT Compilation Pipeline Analysis

### Multi-Pass Compilation

The x86-64 eBPF JIT uses a multi-pass compilation strategy. Blinding stays out of its way by running first:

```c
// Kernel source, abridged: arch/x86/net/bpf_jit_comp.c, Linux 6.15,
// bpf_int_jit_compile(). "..." marks code left out.
tmp = bpf_jit_blind_constants(prog);
/*
 * If blinding was requested and we failed during blinding,
 * we must fall back to the interpreter.
 */
if (IS_ERR(tmp))
	return orig_prog;
if (tmp != prog) {
	tmp_blinded = true;
	prog = tmp;
}
...
for (pass = 0; pass < MAX_PASSES || image; pass++) {
	...
	proglen = do_jit(prog, addrs, image, rw_image, oldproglen, &ctx, padding);
	...
	if (image) {
		if (proglen != oldproglen) {
			pr_err("bpf_jit: proglen=%d != oldproglen=%d\n",
			       proglen, oldproglen);
			goto out_image;
		}
		break;
	}
	if (proglen == oldproglen) {
		...
		header = bpf_jit_binary_pack_alloc(...);
		...
	}
	oldproglen = proglen;
	...
}
```

1. **Before any pass**: `bpf_jit_blind_constants()` rewrites a copy of the program and picks the keys.
2. **Sizing passes**: with no image allocated yet, `do_jit()` works out instruction lengths and jump offsets. The code shrinks from pass to pass, and the loop repeats until the length stops changing.
3. **Final pass**: the kernel allocates memory for the image, and one more pass writes the machine code. If the length changes at this point, that is an error and the image is thrown away. A program split into several functions gets one further pass, once every function's address is known.

Every pass compiles the same blinded program, so the keys can't change between passes and the JIT needs no special handling for them.

### Instruction Selection Implications

Constant blinding also changes which instructions the JIT sees. A 64-bit constant load occupies two BPF instruction slots, one for each half of the constant. Blinding handles the halves separately, each with its own key:

```c
// Kernel source: kernel/bpf/core.c, Linux 6.15, bpf_jit_blind_insn()
case BPF_LD | BPF_IMM | BPF_DW:
	*to++ = BPF_ALU64_IMM(BPF_MOV, BPF_REG_AX, imm_rnd ^ aux[1].imm);
	*to++ = BPF_ALU64_IMM(BPF_XOR, BPF_REG_AX, imm_rnd);
	*to++ = BPF_ALU64_IMM(BPF_LSH, BPF_REG_AX, 32);
	*to++ = BPF_ALU64_REG(BPF_MOV, aux[0].dst_reg, BPF_REG_AX);
	break;
case 0: /* Part 2 of BPF_LD | BPF_IMM | BPF_DW. */
	*to++ = BPF_ALU32_IMM(BPF_MOV, BPF_REG_AX, imm_rnd ^ aux[0].imm);
	*to++ = BPF_ALU32_IMM(BPF_XOR, BPF_REG_AX, imm_rnd);
	if (emit_zext)
		*to++ = BPF_ZEXT_REG(BPF_REG_AX);
	*to++ = BPF_ALU64_REG(BPF_OR,  aux[0].dst_reg, BPF_REG_AX);
	break;
```

One load becomes seven BPF instructions, or eight on JITs that need an explicit zero extension. Only `BPF_REG_AX` is used as scratch, so none of the program's own registers are disturbed.

## Microarchitectural Considerations

### Instruction Cache Impact

Modern x86-64 processors keep recently used code close to the core:

- **L1 Instruction Cache**: Holds recently fetched machine code
- **μOP Cache**: Stores decoded micro-operations

Blinding makes the compiled program larger, because most blinded instructions become three. A larger program takes up more of both. How much that matters depends on the program and on the processor, and I don't have measurements that show it.

### Branch Prediction Effects

XOR instructions aren't branches, so the branch predictor has nothing to predict for them. What blinding does change is a compare with a constant:

```c
// Illustration. Original eBPF: jump if equal to a constant
BPF_JMP_IMM(BPF_JEQ, BPF_REG_0, 0x12345678, 5)

// Illustration. x86-64 without blinding
cmp rax, 0x12345678
je  target

// Illustration. x86-64 with blinding. The key is made up.
mov r10d, 0x495d2971   // 0x12345678 XORed with the key
xor r10, 0x5b697f09    // XOR with the key gives 0x12345678 again
cmp rax, r10
je  target             // the distance grows if code in between was blinded
```

The branch itself is the same conditional jump. As the kernel inserts instructions, it adjusts the BPF jump offsets that cross them.

## Implementation Quirks and Edge Cases

### Zero Immediate Handling

The kernel handles a move of zero as a special case, before the main `switch` in `bpf_jit_blind_insn()`:

```c
// Kernel source: kernel/bpf/core.c, Linux 6.15, bpf_jit_blind_insn()
if (from->imm == 0 &&
    (from->code == (BPF_ALU   | BPF_MOV | BPF_K) ||
     from->code == (BPF_ALU64 | BPF_MOV | BPF_K))) {
	*to++ = BPF_ALU64_REG(BPF_XOR, from->dst_reg, from->dst_reg);
	goto out;
}
```

The move becomes a register XORed with itself, with no key and no extra instructions. This matches what the x86-64 JIT does without blinding, where `emit_mov_imm32()` also turns a zero into `xor`, because it is shorter than `mov`.

The exemption covers moves only. A zero in another instruction, such as a compare or an add, goes through the normal blinding path.

### Cross-Reference Resolution

eBPF programs can call kernel functions (helper calls) and jump to other eBPF programs (tail calls). A helper call does carry a number in its immediate field, but by the time blinding runs it isn't the author's number. The verifier has already replaced the helper ID with an offset to the real function:

```c
// Kernel source: kernel/bpf/verifier.c, Linux 6.15
insn->imm = fn->func - __bpf_call_base;
```

`bpf_jit_blind_insn()` has no case for call instructions, so they pass through unchanged. Another exception is written out in the code: a 64-bit load that holds the address of a BPF subprogram is skipped, because the address isn't a constant the user controls.

## Performance Analysis

**Withdrawn.** Earlier versions of this article gave JIT compilation times, an increase in cache misses, a code-size multiple and runtime overhead percentages. I can't support them with records, so I've removed them. They should be treated as unverified. I'm not replacing them with new figures here.

What the source shows is where the cost comes from. Blinding copies the program and rewrites it before compilation starts, and the JIT then has more instructions to compile.

### Runtime Performance Impact

Runtime cost depends on how many of the instructions that run carry constants:

```c
// Illustration. Every one of these is rewritten by blinding
BPF_MOV64_IMM(BPF_REG_0, 0x12345678),
BPF_MOV64_IMM(BPF_REG_1, 0x87654321), 
BPF_MOV64_IMM(BPF_REG_2, 0xabcdef00),
BPF_MOV64_IMM(BPF_REG_3, 0xfedcba09),

// Illustration. None of these are, because they use registers only
BPF_ALU64_REG(BPF_ADD, BPF_REG_0, BPF_REG_1),
BPF_ALU64_REG(BPF_SUB, BPF_REG_2, BPF_REG_3),
BPF_ALU64_REG(BPF_AND, BPF_REG_0, BPF_REG_2),
```

For a published measurement, see [the commit that added blinding](https://git.kernel.org/stable/c/4f3446bb809f20ad56cadf712e6006815ae7a8f9). Its author, Daniel Borkmann, reports the JIT with blinding as 8% slower than the JIT alone across the 296 cases in the kernel's `test_bpf` suite. That was in 2016, on a suite he describes as having some extremes, so it isn't a prediction for a particular program or a current kernel.

## Debugging and Introspection

### JIT Disassembly

Two tools show the machine code of a loaded program. [`bpftool`](https://github.com/torvalds/linux/blob/v6.15/tools/bpf/bpftool/Documentation/bpftool-prog.rst) reads it from the running kernel:

```bash
# Illustration. Run as root. Replace 42 with an ID from the first command.
bpftool prog show
bpftool prog dump jited id 42
```

It returns no code if `kernel.kptr_restrict` is `2`.

The older `bpf_jit_disasm`, in the kernel's `tools/bpf` directory, disassembles what the JIT prints to the kernel log when `net.core.bpf_jit_enable` is `2`. The kernel warns against using that setting in production, and it isn't available when the kernel is built with `CONFIG_BPF_JIT_ALWAYS_ON`.

The `net.core.bpf_jit_kallsyms` setting doesn't help here. It exports the names and addresses of compiled programs, not their code, and [it is disabled while hardening is on](https://docs.kernel.org/6.15/admin-guide/sysctl/net.html#bpf-jit-kallsyms).

The commit that added blinding includes real output for the same program with and without it. These are the first two moves in the extract it gives, and what each becomes with blinding on:

```
# From the message of kernel commit 4f3446bb809f, shortened

# bpf_jit_harden = 0
39:   mov    $0xa8909090,%eax
3e:   mov    $0xa8909090,%eax

# bpf_jit_harden = 1
39:   mov    $0xe1192563,%r10d
3f:   xor    $0x4989b5f3,%r10d
46:   mov    %r10d,%eax
49:   mov    $0xb8296d93,%r10d
4f:   xor    $0x10b9fd03,%r10d
56:   mov    %r10d,%eax
```

The two original moves load the same constant. With blinding on, each has its own key, and the constant appears in neither.

## Security Analysis

### Threat Model Effectiveness

For the instructions it covers, constant blinding mitigates the specific threat of attacker-chosen immediate values in JIT-compiled code. An attacker can no longer decide which bytes a constant puts into the compiled output.

However, the defense has some limitations:

1. **Instruction Structure**: While immediate values are randomized, the overall instruction structure remains predictable
2. **Register Usage**: Register allocation patterns are still deterministic
3. **Control Flow**: Branch targets and control flow remain unchanged
4. **Coverage**: Only the instructions that `bpf_jit_blind_insn()` has a case for are rewritten. Anything else passes through unchanged. In 2026 I found a case it missed, [CVE-2026-23417](/research/cve-2026-23417/), and Linux 6.15 is among the affected versions

Constant blinding makes JIT spraying harder, but it's not a standalone solution; other vectors (e.g., side-channel attacks) require their own mitigations.

### Entropy Analysis

The effectiveness of constant blinding depends on the quality of the kernel's random number generator. It doesn't depend on a supply of entropy that programs can use up.

In Linux 6.15, `get_random_u32()` returns output from a stream cipher. The [overview in `random.c`](https://github.com/torvalds/linux/blob/v6.15/drivers/char/random.c#L18) describes the design: once enough entropy has been collected, it becomes the key of a cipher that is expanded indefinitely, and the key is refreshed from time to time. Drawing 32 bits for a blinding key doesn't subtract 32 bits from anything, so loading many programs doesn't starve other users of the generator, such as TLS.

The time to be careful is early boot, before the generator has been seeded. That applies to everything that asks the kernel for random numbers, not to blinding in particular.

## Comparison with Other JIT Hardening Techniques

### Address Space Layout Randomization (ASLR)

Address randomization makes it harder to know where JIT code is loaded, while constant blinding randomizes part of the content of that code. The JIT also starts each program at a random offset inside its allocation and fills the space around it with trapping instructions. These defenses are complementary:

- **Address randomization**: Makes it harder to know where the code is
- **Constant Blinding**: Prevents choosing the bytes of constants inside it

### Control Flow Integrity (CFI)

Intel's Control-flow Enforcement Technology (CET) has two parts. Shadow stacks keep a protected copy of return addresses. Indirect branch tracking (IBT) requires an indirect call or jump to land on an `ENDBR` instruction. According to the [Linux 6.15 documentation](https://docs.kernel.org/6.15/arch/x86/shstk.html), the 64-bit kernel supports shadow stacks for user space only, and IBT for the kernel itself.

The x86-64 JIT takes part in IBT by emitting `ENDBR` where a program can be entered:

```c
// Kernel source: arch/x86/net/bpf_jit_comp.c, Linux 6.15
#ifdef CONFIG_X86_KERNEL_IBT
#define EMIT_ENDBR()		EMIT(gen_endbr(), 4)
#define EMIT_ENDBR_POISON()	EMIT(gen_endbr_poison(), 4)
#else
#define EMIT_ENDBR()
#define EMIT_ENDBR_POISON()
#endif
```

IBT limits where indirect calls and jumps can land, which makes jumping into the middle of an instruction harder. It doesn't check returns, and that is the part kernel shadow stacks would cover. CET therefore doesn't replace constant blinding.

## Future Directions

### Compiler-Based Approaches

The ideas in this section are speculation, not descriptions of kernel work in progress. LLVM already compiles C into eBPF, but that happens in user space, before the program is loaded, so a compiler can't be trusted to apply a defense against the program's author. A hardening step written with LLVM would have to run inside the trusted part of the system:

```c
// Illustration. Hypothetical, not taken from any project
LLVMValueRef blinded_const = LLVMBuildXor(builder,
    LLVMBuildLoad(builder, random_key, "key"),
    LLVMConstInt(i32_type, original_value, false),
    "blinded");
```

This could enable more sophisticated transformations like instruction scheduling randomization or alternative instruction encoding.

### Hardware Integration

Future processors might provide dedicated instructions for JIT hardening:

```asm
; Illustration. This instruction does not exist
JITLOAD %rax, 0x12345678, %random_state
; Loads immediate with hardware-assisted randomization
```

Such instructions could provide constant blinding with minimal performance overhead and stronger security guarantees.

## Summarizing up

eBPF's constant blinding mechanism represents a thoughtful balance between security and performance. It makes JIT spraying harder by taking away the attacker's choice of constants, and it costs extra work when a program is compiled and when it runs.

The interesting engineering decision is where it lives. Because blinding rewrites BPF rather than machine code, one implementation serves every JIT that calls it, and the multi-pass compiler never has to know about it. The other side of that decision is that the rewrite has to know every kind of instruction that can carry a constant.

Constant blinding is a partial defense, most effective when paired with others such as address randomization and IBT.

## Corrections {#corrections}

Made on 30 December 2026, against the Linux 5.15 and 6.15 source.

**Corrected**

- **Where blinding happens.** It is in `kernel/bpf/core.c`, not in the x86 JIT. It runs once, before the JIT's passes, not between the first and second.
- **The JIT loop.** A length change on the final pass is an error, not a reason for another pass.
- **The `bpf_jit_harden=1` check.** The listing had the condition backwards. Privileged processes are the ones exempt.
- **Random keys.** `bpf_get_random_key()` isn't in either kernel version. The kernel has no special case for a zero key, so the bias I described doesn't exist. I also removed a remark that the keys typically come from RDRAND.
- **Helper calls.** The verifier resolves helper addresses before blinding runs, not after. The listing with a separate branch for blinding wasn't kernel code.
- **Zero constants.** Moves of zero are not blinded with a key.
- **Worked examples.** The keys in the first example and the compare example didn't recover the original constants, and the 64-bit expansion wasn't what the kernel produces.
- **Branch prediction.** XOR instructions aren't branches and aren't predicted. I also removed a claim about retraining the branch target buffer, which had no source.
- **Viewing blinded code.** `bpf_jit_kallsyms` doesn't show code and is off while hardening is on. The sample output couldn't have come from the steps given. In its place is an extract from the kernel commit.
- **Entropy.** In Linux 6.15, generating keys doesn't use up the kernel's entropy.
- **Intel CET.** The code shown mixed up its two parts, and CET doesn't replace blinding.
- **LLVM.** I removed a claim about kernel patches from 2024 and 2025, which had no source.

**Withdrawn**

- The compilation time table, including the test system it named.
- The 15 to 25% increase in L1 instruction cache misses.
- The "3-4x" code size figure.
- The 20 to 40% and 5 to 15% runtime overhead ranges.
- The statement that this analysis used dynamic instrumentation, and the measurement code that went with these figures.

**Listings and references**

- Listings that looked like kernel code but weren't, including one marked "From bpf_jit_comp.c", have been replaced with kernel source or labelled as illustrations.
- The reference to a 2023 Linux Plumbers Conference talk linked to an unrelated session from 2018, so I removed it. The general kernel source link now points to specific versions, and the general mailing list link is replaced by the commit that added blinding.

## References

Kernel source and documentation, Linux 6.15:

1. [`kernel/bpf/core.c`](https://github.com/torvalds/linux/blob/v6.15/kernel/bpf/core.c#L1293): `bpf_jit_blind_insn()` and `bpf_jit_blind_constants()`
2. [`include/linux/filter.h`](https://github.com/torvalds/linux/blob/v6.15/include/linux/filter.h#L1314): `bpf_jit_blinding_enabled()` and `bpf_jit_kallsyms_enabled()`
3. [`arch/x86/net/bpf_jit_comp.c`](https://github.com/torvalds/linux/blob/v6.15/arch/x86/net/bpf_jit_comp.c#L3552): `bpf_int_jit_compile()`
4. [`kernel/bpf/verifier.c`](https://github.com/torvalds/linux/blob/v6.15/kernel/bpf/verifier.c#L22375): helper calls resolved before the JIT runs
5. [`drivers/char/random.c`](https://github.com/torvalds/linux/blob/v6.15/drivers/char/random.c#L18): design of the random number generator
6. [Network sysctls](https://docs.kernel.org/6.15/admin-guide/sysctl/net.html): `bpf_jit_enable`, `bpf_jit_harden` and `bpf_jit_kallsyms`
7. [CET shadow stack](https://docs.kernel.org/6.15/arch/x86/shstk.html): which parts of CET the kernel supports
8. [`bpftool prog`](https://github.com/torvalds/linux/blob/v6.15/tools/bpf/bpftool/Documentation/bpftool-prog.rst)

Linux 5.15, for comparison:

9. [`kernel/bpf/core.c`](https://github.com/torvalds/linux/blob/v5.15/kernel/bpf/core.c#L955), [`include/linux/filter.h`](https://github.com/torvalds/linux/blob/v5.15/include/linux/filter.h#L1108) and [`arch/x86/net/bpf_jit_comp.c`](https://github.com/torvalds/linux/blob/v5.15/arch/x86/net/bpf_jit_comp.c#L2264)

History and background:

10. [bpf: add generic constant blinding for use in jits](https://git.kernel.org/stable/c/4f3446bb809f20ad56cadf712e6006815ae7a8f9), Daniel Borkmann, May 2016, released in Linux 4.7
11. ["BPF and XDP Reference Guide" - Cilium Documentation](https://docs.cilium.io/en/stable/bpf/)
12. ["Intel 64 and IA-32 Architectures Software Developer's Manual"](https://software.intel.com/content/www/us/en/develop/articles/intel-sdm.html)

---

## Connect With Me


If you found this analysis interesting or have questions about eBPF internals, kernel security, or want to collaborate on security research, feel free to reach out:

- [LinkedIn](https://www.linkedin.com/in/sachinkumardhaka/)
- [Email](mailto:xcyfun@protonmail.com)
- [Discord](https://discord.com/users/346443596641075200)


I'm always interested in discussing low-level security topics, kernel internals, and emerging threats in systems security. Whether you're working on similar research, have feedback on this analysis, or want to explore collaboration opportunities, don't hesitate to get in touch!

