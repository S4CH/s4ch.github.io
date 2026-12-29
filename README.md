# cyfun.dev

Source for [cyfun.dev](https://cyfun.dev), the site of Sachin Kumar (CyFun). Built with Hugo extended, no theme and no JavaScript dependencies. Pushing to `main` builds the site and publishes it to `gh-pages`.

Older writeups from the Docusaurus site are on the [main-old](https://github.com/S4CH/s4ch.github.io/tree/main-old) branch.

## Run it

```bash
hugo server          # http://localhost:1313
hugo --minify        # what CI runs; output in public/
```

## Where things live

| To change | Edit |
| --- | --- |
| Homepage introduction | `content/_index.md` |
| Homepage "Selected work" | `data/selected.yaml` |
| Analysis published on other sites | `data/publications.yaml` |
| Talks | `talks` in the front matter of `content/speaking.md` |
| About, Contact, Archive | `content/about.md`, `content/contact.md`, `content/archives.md` |
| Failure Chronicles index | `data/chronicles.yaml` |
| The agent-belief essay's sources, rules and outcomes, and the homepage figure drawn from them | `data/belief.yaml` |
| Name, job title, email, profiles | `config/_default/params.toml` |
| Navigation | `config/_default/menus.toml` |
| Colours, type, spacing | the variables at the top of `assets/css/main.css` |

## Publish an article

```bash
hugo new content blog/my-post.md
hugo new content research/my-finding.md
hugo new content --kind writeup writeups/hackthebox/name.md
```

Set `draft` to false when it is ready. Dates in the future are not built.

| Front matter | Meaning |
| --- | --- |
| `description` | Search result text and the standfirst. Required. |
| `summary` | Text shown in lists. |
| `seoTitle` | Page `<title>` when the headline is too long or unclear in search. |
| `lastmod` | Revision date. Set it only for a real revision. Falls back to git. |
| `showtoc` | Table of contents. |
| `series` | `["Failure Chronicles"]` adds the post to that series. Give it an entry in `data/chronicles.yaml` too: that is where its number and drawing come from. |
| `related` | Paths of related pages, shown at the end. |
| `work` | Research only: `original` (I found it), `analysis` (somebody else found it), `note`. |
| `facts` | Research only: name and value pairs shown as a table under the title. |
| `correction` | Shown as a "Revision note" above the article. Markdown, and it can run to several paragraphs. Start it with the date. |
| `cite` | Research only: adds a BibTeX entry. |

`work` decides which part of the research page an entry appears in. If somebody else found the bug, use `analysis` and name them in the first paragraph.

The "Agents, AI targets and isolation" list on the research page comes from `engineering` in `content/research/_index.md`.

Addresses of retired CTF lab machines (private IP ranges, `.thm`, `.htb`, `.pwn` and a few others) are printed instead of linked. The rule is in `layouts/_default/_markup/render-link.html`. Images on other sites that no longer load are listed in `data/remote_images.yaml` and shown as a short note.

To define a term beside the text, write `{{< note "verifier" >}}The part of the kernel that...{{< /note >}}`. It sits in the margin on wide screens, opens in place on narrow ones, and is always visible without JavaScript.

Code blocks get a copy button, tables scroll on small screens, headings get anchors, and social images are generated from the title at build time.

## Design notes

The page grid is the layout of a BPF instruction: 8 bits of opcode, 8 of registers, 16 of offset, 32 of immediate. Margin notes sit in the first 16 bits and text starts at bit 16. Ochre is the one accent. It is for links, the current page and the part of a figure that matters.

`figure` in `data/selected.yaml` names a drawing: `insn`, `yield` or `week`, from `layouts/partials/figure-*.html`.

The rule under the header opens to explain that grid (`layouts/partials/rule-open.html`). It shows the instruction from CVE-2026-23417, drawn on the page's own columns. It is a `<details>` element with no script.

Hatching means hidden or masked. Ochre marks what the figure is about. `--mark` is the grey for everything else in a drawing: it is light enough to tell from ochre without seeing colour.

Fonts are self-hosted: Source Serif 4 and IBM Plex Mono, both under the SIL Open Font License. The site's own code makes no third-party requests. Some old writeups embed images from hosts such as imgur; those load with no referrer.

## Motion figures

Some figures can be played. `motion/README.md` explains how they work, how to add one and how to
export clips. Hugo builds everything the site needs; the Node workspace in `motion/` is only for exports.
