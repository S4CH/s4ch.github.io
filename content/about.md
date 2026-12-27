+++
title = "About"
description = "Sachin Kumar, known as CyFun: security researcher and founding platform engineer at Kryptsec, working on the Linux kernel, AI agents and isolation."
layout = "about"
comments = false
+++

I'm Sachin. Online I go by CyFun. I'm a security researcher and the founding platform engineer at [Kryptsec](https://kryptsec.com).

## What I'm working on

At Kryptsec I work on the platform behind our security labs: vulnerable virtual machines started on demand, browser terminals that sit right beside the targets, and AI systems that are meant to be attacked. Players get a shell inside our network, so isolation is most of the job. When it goes wrong I [write it up](/series/failure-chronicles/).

Outside Kryptsec I do kernel research and build Hematron, a harness that runs coding agents unattended and [never lets git read what they wrote](/blog/never-let-git-read-agent-dot-git/).

## How I got here

My early work was HackTheBox and TryHackMe, both practice machines and guided rooms, and [the writeups](/writeups/) are still here. At iZOOlogic I worked on threat intelligence, including [predicting the domains of a phishing campaign](/research/hunting-210k-phishing-urls/). In 2026 I found [a store that BPF constant blinding skipped](/research/cve-2026-23417/) and sent the fix to the Linux kernel.

## Problems that interest me

The kernel bug was a security check that skipped an instruction it didn't know. The cleanup job that [deleted 28 production labs](/blog/dev-cleanup-job-deleted-production-labs/) could delete anything in the cluster but only knew about one environment. I like bugs of this kind, where each part does its job and the whole still fails.

AI agents have a version of it too. An agent acts on its memory, its files and its tool output, and any of those can come from somebody else.

## Background

- **Kryptsec.** Founding Platform Engineer, currently.
- **iZOOlogic.** Security engineer, previously. Threat intelligence, phishing investigations and vulnerability advisories.
- **MNIT Jaipur.** BTech, 2024.

## Working together

I'm glad to hear from people working on kernel security, isolation or agent security, from conference organisers, and from engineers with a hard problem in one of those areas. [Here is how to reach me](/contact/).
