---
status: draft
---

# Findings

## Executive summary

I asked {{run.models}} free AI models {{n.prompts}} questions that real buyers ask, like "what's the best tool to find someone's work email?". Then I counted which tools they recommended.

AeroLeads got {{sov.AeroLeads}} of the {{n.recommendations}} recommendations. That puts it at {{rank.AeroLeads}} among the tools I track. {{sov.leader}} came first with {{sov.leaderShare}}.

AeroLeads was left out of {{gaps.count}} of the {{n.prompts}} questions, even though competitors were recommended there. In short: when a buyer asks an AI for a tool like ours, they almost never hear our name. I think the main fix is not the product. It's getting AeroLeads onto the web pages and comparisons these models learn from.

## What we found

1. **AeroLeads is almost invisible.** Only {{rate.recommend.AeroLeads}} of {{n.responses}} answers recommend it. It shows up in {{prompts.withAeroLeads}} questions. When it does show up, it's around position {{position.AeroLeads}} in the list. That's based on only {{position.n}} answers, so it's a hint, not a fact. In {{prompts.withAeroLeadsNamed}} of those questions, the buyer had already named AeroLeads, like "Compare RocketReach, Lusha and AeroLeads". When buyers don't name AeroLeads, the models didn't recommend it.
2. **We're missing from our most basic use cases.** For {{gaps.top1.prompt}}, AeroLeads was missing from {{gaps.top1.missing}} answers. The models picked {{gaps.top1.winners}} instead. For {{gaps.top2.prompt}}, it was missing from {{gaps.top2.missing}}, and {{gaps.top2.winners}} won. These are exactly the questions AeroLeads should own.
3. **There are more competitors than we thought.** The models recommended {{discovered.count}} tools that aren't on my list. The most common was {{discovered.top}} ({{discovered.topCount}} answers). The top five were {{discovered.list}}. Some of them only check emails rather than find them, but a few compete with us directly.
4. **The gap is the same across models.** All {{model.count}} models name AeroLeads in about {{model.rateRange}} of their answers ({{model.hitsEach}}). No model is clearly better or worse for us, so the fix is the same everywhere: get onto the pages these models learn from.

## A small manual sample

This is a small qualitative sample: {{comparison.sharedPrompts}} questions asked in each of the free web apps of ChatGPT, Claude and DeepSeek, in incognito mode. That's {{n.manual}} answers in total. It is not a measurement. It is kept apart from the numbers above and never mixed into them.

On those questions, {{manual.recommendRate}} of the web-app answers recommended AeroLeads, compared with {{api.recommendRate}} of the API answers. With this few answers, treat it as a sanity check that the free API models aren't telling a completely different story.

## How much to trust this

- Each answer was checked by rules first: a brand only counts if its name is really in the text. The AI classifier can't add brands on its own.
- {{n.truncated}} answers were cut off because they hit the length limit. They are still counted, but marked on the run page.
- These are free models only. Paid ChatGPT or Claude with web search might answer differently.

## Experiments for next week

1. **Publish a "LinkedIn email finder" comparison page.** What changes: one honest page comparing AeroLeads with {{gaps.top1.winners}} for finding work emails from LinkedIn. What to watch: how often AeroLeads is recommended for that question. Right now it's missing from {{gaps.top1.missing}} answers. How to measure: rerun the weekly radar and compare that question's row. Every link we place gets a tagged URL (utm_source=ai_comparison), so visits from it show up in analytics.
2. **Get listed on the pages the models cite.** What changes: ask the "best tools" lists and review sites on the insights page to include AeroLeads. Many of them rank {{sov.leader}} and others but not us. What to watch: AeroLeads' share of voice, now {{sov.AeroLeads}}. How to measure: track each listing in a sheet, give each one its own tagged link (utm_source=listicle, utm_content set to the site name), and compare share of voice over the next runs.
3. **Answer the phone-number question directly.** What changes: a page about mobile number coverage, with clear numbers and how we got them, aimed at {{gaps.top2.prompt}}. What to watch: how often we're recommended on phone-number questions, where {{gaps.top2.winners}} win today. How to measure: the weekly radar rows for those questions, plus signups from the page's tagged links (utm_source=mobile_coverage).
