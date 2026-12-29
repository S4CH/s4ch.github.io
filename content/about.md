+++
title = "About"
description = "Sachin Kumar, known as CyFun: security researcher and founding platform engineer at Kryptsec, working on the Linux kernel, AI agents and isolation."
layout = "about"
comments = false
+++

I'm Sachin. Online I go by CyFun. I'm interested in what happens when a system we trust behaves differently from what its designers intended. That has taken me from CTF boxes to the Linux kernel, and now to AI agents.

## What I'm working on

I'm the founding platform engineer at [Kryptsec](https://kryptsec.com). I work on the platform behind our security labs: vulnerable virtual machines started on demand, browser terminals that sit right beside the targets, and AI systems that are meant to be attacked. Players get an interactive shell, so isolation is most of the job. When something breaks I often [write it up](/series/failure-chronicles/).

Outside Kryptsec I do kernel research and build Hematron, a harness that runs coding agents unattended. It keeps [credentials, git configuration and the test policy](/blog/never-let-git-read-agent-dot-git/) out of the agents' reach.

## How I got here

The first commit to this site is from March 2022, and its message is "HackTheBox writeups unboxed". That sums up what I was doing. [The writeups](/writeups/) are still here, and so, for some reason, is [my advice on GeoGuessr](/blog/geoguessrtipsandtricks/).

At iZOOlogic I worked on real attacks. I looked into [mailboxes taken over without a stolen password](/research/oath-exploited-by-attackers/). Then a colleague sent me a phishing link whose name was three fruits glued together, and I spent the next while learning [how its makers named things](/research/hunting-210k-phishing-urls/).

In June 2025 I wrote some notes on how the Linux kernel hides the constants in BPF programs. In early 2026 I found a kind of instruction where [it didn't](/research/cve-2026-23417/), and sent the fix.

Now I build machines meant to be broken into, and work on keeping everything else safe from them.

## The question I keep meeting

What does a system do with something it doesn't recognise?

The kernel's hardening pass ignored it, and let it through. Our [cleanup job](/blog/dev-cleanup-job-deleted-production-labs/) deleted it: 28 production labs in 30 days. An AI agent reads it, and may do what it says.

Each was working as written. So I look for the place where a system meets the unknown, and check whether it stops. With agents I'm interested in how to limit what a fooled one can do, and in [how it might notice](/blog/what-should-an-agent-believe/).

## Background

- **Kryptsec.** Founding Platform Engineer, currently.
- **iZOOlogic.** Security engineer, previously. Threat intelligence, phishing investigations and vulnerability advisories.
- **MNIT Jaipur.** BTech, 2024.

## Working together

I'm glad to hear from people working on kernel security, isolation or agent security, from conference organisers, and from engineers with a hard problem in one of those areas. [Here is how to reach me](/contact/).
