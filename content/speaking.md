---
title: "Speaking"
description: "Black Hat USA 2026 Briefing by Sachin Kumar: When BPF Blinding Goes Dark. Summary, slides, session link and speaking enquiries."
layout: speaking
url: /speaking/
sitemap:
  priority: 0.8
bio: >-
  Sachin Kumar, known as CyFun, is a security researcher and the founding platform engineer at Kryptsec. Sachin found and patched CVE-2026-23417, a gap in the Linux kernel's BPF constant blinding, and presented the research in an on-demand Black Hat USA 2026 Briefing. Sachin also builds Hematron, a harness for running coding agents unattended. Earlier work at iZOOlogic uncovered 8,739 phishing domains aimed at 24 Indian banks and payment brands.
talks:
  - title: "When BPF Blinding Goes Dark: Smuggling Raw Gadgets into the Linux Kernel"
    event: Black Hat USA 2026
    eventURL: https://blackhat.com/us-26/
    location: Online, on demand
    date: 2026-08-14
    dateNote: 14 August 2026
    format: 30-minute Briefing, on demand
    session: https://blackhat.com/us-26/briefings/schedule/index.html#when-bpf-blinding-goes-dark-smuggling-raw-gadgets-into-the-linux-kernel-52484
    slides: https://i.blackhat.com/BH-USA-26/Presentations/BPF-Blinding-BlackHat-USA-2026.pdf
    recording: Not public that I know of. Pass holders could watch until 14 September.
    research: /research/cve-2026-23417/
    abstract: |
      `bpf_jit_harden=2` is supposed to be the kernel's strongest setting against JIT spraying: the constants a program's author controls are masked with a random key before the compiler sees them. When BPF arenas (memory a BPF program can share with user space) arrived in Linux 6.9, the verifier began rewriting some stores into a new form. The masking pass had no case for it, so those constants landed unmasked in executable kernel memory.

      Black Hat's review board vets every Briefing before it's accepted. This one follows a BPF program through verification, rewriting, blinding and native code generation. It shows how the unmasked store is reached, and why the obvious one-line fix is wrong.
---

I speak about kernel security. I'm glad to talk about isolation and agent security too.
