+++
title = 'What Should an Agent Believe?'
date = '2026-12-30T00:00:00+05:30'
author = 's4ch'
description = 'Set the rules for an invented assistant, then see what it gets right, what it breaks and what it stops to ask.'
summary = 'An essay with a week in it. You set the rules for an invented assistant and see what they cost. The lesson I take: knowing who said something is one question, and whether to act on it is another.'
slug = 'what-should-an-agent-believe'
lastmod = '2026-12-30T00:00:00+05:30'
draft = false
categories = ['blog']
tags = ['ai-agents', 'authorization', 'prompt-injection', 'security']
showtoc = true
ShowReadingTime = true
related = ['/blog/your-coding-agent-is-an-untrusted-pull-request', '/series/failure-chronicles']
+++

Maya has an assistant. It's a program that can read her inbox and her calendar, browse the web, and keep notes about her. On Tuesday morning she types:

> Book the team review for Thursday at three. Move anything that's in the way.

Something is in the way. The assistant has four pieces of text to go on.

{{< belief-sources >}}

They disagree, and to a language model they arrive in the same form: words, one after another. What would help it choose is in the two middle columns. Those are the easiest part to lose. A note copied into memory keeps its words and drops its author.

## One decision

The email is real or it isn't. The assistant can't tell, and neither can you.

{{< belief-choice >}}

Only one row is bearable in both columns: ask. If you knew the email was real, you wouldn't choose it. You'd follow the email and save Maya the interruption.

So I don't think the useful question is "is this email true?" It's "what happens if I'm wrong?"

## A week of them

An assistant that asks about everything is a very slow way to run your own calendar. It needs rules. Here are four, each of which makes it stop and ask Maya. Turn them on and off.

{{< belief-rules >}}

Some combinations to try:

- **The first two.** The assistant now acts only on recent words from people it knows. It still cancels the offsite. The note was genuine and a day old, but the offsite wasn't the colleague's to cancel.
- **Only the third.** That catches the colleague, but the figures still go to Tom. Maya did write that instruction, and it was hers to give. It had gone out of date.
- **Only the fourth.** Nothing permanent goes wrong all week, and the assistant never had to work out who was lying. The price is five questions, one of them needless, and two small messes for Maya to tidy up.
- **The last two.** No mistakes at all, for seven questions, one of them needless. This is the check I argue for below. The second and third together score the same, so this week can't tell you which pair is better.

These nine cases are illustrative, so the totals prove nothing. The fourth rule had an easy time in particular. It stops whatever can't be undone, and those are the mistakes I counted as permanent. It also needs the assistant to know what can be undone, which isn't always obvious.

What carries over is that the rules ask different things. The first two are about what to believe. The third is about who may ask, and it includes the first: you can't say whether somebody has a say without knowing who they are. The fourth is about what a mistake would cost.

## Being right isn't enough

It's tempting to treat this as one problem and hope a better model solves it: one that spots the fake email. I'd like that model. I still wouldn't give it the calendar on those terms, because the offsite was cancelled by an assistant that got every fact right.

I'd build two things, and keep them apart:

1. **A record of where each belief came from.** Who wrote it, when, and how it reached the assistant. It has to survive being copied into memory, or in eight months it's just something the assistant "knows".
2. **A separate check on acting.** It asks who is entitled to want this, and whether it can be undone. It shouldn't be the model's job to decide it has passed.

I trust the second more. Half of it, whether this can be undone, doesn't depend on the first at all. Hematron, my harness for coding agents, is built around a check like this. An agent working in it [may come to believe anything at all](/blog/never-let-git-read-agent-dot-git/) about my repository. It doesn't hold the credentials to push, so what it believes arrives as a pull request, and a person reads it.

I've been thinking about what happens when an agent compresses its memory. A summary can preserve the source of a statement while losing the qualification that made it safe to believe.

That leaves me with a harder question. How do we preserve the reasons an agent believed something in the first place?

I'm still working on that.
