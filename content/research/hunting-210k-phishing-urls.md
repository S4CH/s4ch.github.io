---
title: "How fruit names exposed 8,739 phishing domains"
seoTitle: "How fruit names exposed 8,739 phishing domains aimed at 24 Indian banks"
date: 2026-12-28T00:00:00+05:30
lastmod: 2026-12-30T00:00:00+05:30
workDate: 2025-10-29
draft: false
slug: hunting-210k-phishing-urls
work: original
role: "Investigated, published"
weight: 2
categories: ["research"]
tags: ["phishing", "threat-analysis", "reverse-engineering", "osint"]
description: "A colleague sent me one phishing link, named after three fruits. The way its makers chose names led to thousands more, aimed at 24 Indian banks and payment brands."
summary: "A phishing campaign built its domain names out of fruit. Modelling that habit turned one reported link into 8,739 live domains."
showtoc: true
facts:
  - name: My part
    value: "Investigation, detection method, report"
  - name: Published
    value: "[iZOOlogic, 29 Oct 2025](https://izoologic.com/industry-news-update/how-reverse-engineering-markov-chains-exposed-a-china-based-phishing-empire-targeting-24-indian-banks/)"
  - name: Candidates generated
    value: "About 33 billion different names"
  - name: Domains found live
    value: "8,739, all on Surge.sh"
  - name: Targets
    value: "24 Indian banks and payment brands"
  - name: Campaign
    value: "1 to 17 Oct 2025"
  - name: Outcome
    value: "All 8,739 domains removed within 48 hours of 17 Oct 2025"
cite:
  key: kumar2025phishing
  type: misc
  title: "Hunting 210K Phishing URLs: How Reverse Engineering \\& Markov Chains Exposed a China-Based Phishing Empire Targeting 24 Indian Banks"
  howpublished: "iZOOlogic"
  url: "https://izoologic.com/industry-news-update/how-reverse-engineering-markov-chains-exposed-a-china-based-phishing-empire-targeting-24-indian-banks/"
  month: oct
  year: 2025
related: ["/research/oath-exploited-by-attackers"]
---

In October 2025 a colleague at iZOOlogic sent me one link: `grapefruitkiwilime.surge[.]sh`. It opened a page offering a Diwali bonus and a grid of 24 Indian banks and payment apps. Choosing one led to a copy of its login page.

The name was the interesting part. Somebody was generating domains by gluing fruit together. If I could learn how they did it, I could find the rest before anyone reported them.

{{< motion-figure scene="field" >}}

This page is a summary. The [full report](https://izoologic.com/industry-news-update/how-reverse-engineering-markov-chains-exposed-a-china-based-phishing-empire-targeting-24-indian-banks/), under my byline, is on the iZOOlogic site.

## Why reporting them one at a time didn't work

The campaign had two layers. The {{< note "Surge.sh" >}}A hosting service for static pages. Anyone can publish one from the command line at a name of their choosing.{{< /note >}} domains were nearly empty pages, each loading an iframe. The phishing kit itself was hosted behind Cloudflare, and every domain pointed at it.

So the domains were disposable. Reporting one removed one. The operators could make more for free, and the kit stayed up. Taking the campaign down meant finding all of it at once.

## Learning the attacker's habit

The names joined three or four fruits, often with a deliberate typo, like `maandarin`. Trying every combination of 847 fruits, with typos, was hopeless. But the names weren't random. Some fruits followed others far more often than chance.

That's what a {{< note "Markov chain" >}}A model that picks each next item by looking only at the one before. Here: after this fruit, which fruit usually comes?{{< /note >}} models. I trained one on the domains I already had, used it to generate likely names, and mutated those with small edits to imitate the typos. Each round fed the next. The final list held 33,041,287,872 different names. Running it across a distributed lab took about four and a half days.

{{< figure-yield >}}

The yield was terrible: one live domain for every 3.8 million names on the list. I accepted that, because a guess is cheap and a missed domain stays online.

## Inside the kit

The kit hid its JavaScript under five layers of obfuscation, fought back when a debugger opened, and used 11 ways of fingerprinting the visitor's device. It copied out stolen credentials over several channels, so blocking one wasn't enough.

Each domain served 24 fixed paths, one per target. The URL total is 8,739 domains x 24 paths, which is 209,736. Of the 24 templates, 23 were live and one was dormant.

## What the numbers don't say

- **33 billion is the length of the list.** It counts the names the model and the typo step generated, with duplicates removed, before any were tried. It isn't a count of web requests.
- **8,739 is what the model found.** Names it never guessed aren't in the count, and I can't say how many there were.
- **209,736 is a multiplication.** It counts addresses, the dormant template's included, and they all led to the same kit. It isn't a count of separate phishing sites.
- **Neither is a count of victims.** The report doesn't give one, and domains are a poor guide to it.

## Who was behind it

The report attributes the campaign to China-based operators. The evidence is in the code: comments in traditional and simplified Chinese, references to Chinese banks and payment platforms, and Chinese national cryptography standards. It names no individual or group.

## What happened next

iZOOlogic reported all 8,739 domains to Surge.sh and Cloudflare and notified the 24 institutions. The takedown began on 17 October 2025. Cloudflare suspended the phishing pages within 24 hours, and Surge.sh removed all 8,739 subdomains within 48. The indicators went out through iZOOlogic's threat intelligence feed.

I did the reverse engineering, designed the prediction method, ran the search and wrote the report. The takedown was a company effort, carried out with the hosting providers.

## What I took from it

The operators varied the names to avoid being matched. But the variation had a pattern, and that was enough to find thousands of them.
