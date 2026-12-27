+++
title = "About"
description = "Sachin Kumar, known as CyFun: security researcher and founding platform engineer at Kryptsec, working on the Linux kernel, AI agents and isolation."
layout = "about"
comments = false
+++

I'm Sachin. Online I go by CyFun. I'm interested in what happens when a system we trust behaves differently from what its designers intended. That has taken me from CTF boxes to the Linux kernel, and now to AI agents.

## What I'm working on

I'm the founding platform engineer at [Kryptsec](https://kryptsec.com). I work on the platform behind our security labs: vulnerable virtual machines started on demand, browser terminals that sit right beside the targets, and AI systems that are meant to be attacked. Players get an interactive shell, so isolation is most of the job. When it goes wrong I [write it up](/series/failure-chronicles/).

Outside Kryptsec I do kernel research and build Hematron, a harness that runs coding agents unattended. It keeps [credentials, git configuration and the test policy](/blog/never-let-git-read-agent-dot-git/) out of the agents' reach.

## How I got here

My early work was HackTheBox machines and TryHackMe rooms, and [the writeups](/writeups/) are still here. At iZOOlogic I worked on threat intelligence, including a phishing campaign whose [domain names turned out to be predictable](/research/hunting-210k-phishing-urls/). In 2026 I sent a [security fix](/research/cve-2026-23417/) to the Linux kernel.

## Problems that interest me

The kernel bug was a security check that skipped an instruction it didn't know. The cleanup job that [deleted 28 production labs](/blog/dev-cleanup-job-deleted-production-labs/) had permission to delete production's labs but only knew about dev's.

AI agents raise the same question. An agent that remembers things, uses tools and acts on its own has to decide what to trust, and the text it reads can come from anyone. I'm interested in how to limit what a fooled agent can do, and in how it might notice.

## Background

- **Kryptsec.** Founding Platform Engineer, currently.
- **iZOOlogic.** Security engineer, previously. Threat intelligence, phishing investigations and vulnerability advisories.
- **MNIT Jaipur.** BTech, 2024.

## Working together

I'm glad to hear from people working on kernel security, isolation or agent security, from conference organisers, and from engineers with a hard problem in one of those areas. [Here is how to reach me](/contact/).
