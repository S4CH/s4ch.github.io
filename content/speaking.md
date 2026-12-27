---
title: "Speaking"
description: "Black Hat USA 2026 Briefing by Sachin Kumar: When BPF Blinding Goes Dark. Summary, slides, session link and speaking enquiries."
layout: speaking
url: /speaking/
sitemap:
  priority: 0.8
bio: >-
  Sachin Kumar, known as CyFun, is a security researcher and the founding platform engineer at Kryptsec. In 2026 Sachin found and fixed CVE-2026-23417, a gap in the Linux kernel's BPF constant blinding, and covered it in an on-demand Black Hat USA Briefing. Earlier work at iZOOlogic includes predicting 8,739 domains of a phishing campaign against Indian banks.
talks:
  - title: "When BPF Blinding Goes Dark: Smuggling Raw Gadgets into the Linux Kernel"
    event: Black Hat USA 2026
    eventURL: https://blackhat.com/us-26/
    location: Online, on demand
    date: 2026-08-06
    dateNote: 14 August 2026, on demand. Listed in the programme for 6 August.
    format: Briefing, 30 minutes, on demand only
    tracks: Platform Security; Exploit Development & Vulnerability Discovery
    session: https://blackhat.com/us-26/briefings/schedule/index.html#when-bpf-blinding-goes-dark-smuggling-raw-gadgets-into-the-linux-kernel-52484
    slides: https://i.blackhat.com/BH-USA-26/Presentations/BPF-Blinding-BlackHat-USA-2026.pdf
    recording: "On demand for Briefings pass holders, 14 August to 14 September 2026. I don't know of a public recording yet."
    research: /research/cve-2026-23417/
    abstract: |
      `bpf_jit_harden=2` is supposed to be the kernel's strongest setting against JIT spraying: the constants a program's author controls are masked with a random key before the compiler sees them. When BPF arenas (memory a BPF program can share with user space) arrived in Linux 6.9, the verifier began rewriting some stores into a new form. The masking pass had no case for it, so those constants landed unmasked in executable kernel memory.

      The Briefing follows a BPF program through verification, rewriting, blinding and native code generation. It shows how the unmasked store is reached, and why the obvious one-line fix is wrong.
---

I speak about kernel security and isolation. My most recent talk was an on-demand Black Hat USA 2026 Briefing on a gap in BPF hardening.
