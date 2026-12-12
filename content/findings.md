---
status: draft
---

# Findings

## Executive summary

When buyers ask free AI models which contact-data tool to use, AeroLeads gets {{sov.AeroLeads}} of the {{n.recommendations}} recommendations, ranking {{rank.AeroLeads}}, while {{sov.leader}} leads with {{sov.leaderShare}}. AeroLeads is missing from {{gaps.count}} of {{n.prompts}} prompts where competitors are recommended, including the most basic one: finding a work email from a LinkedIn profile. The fix is less about the product and more about being on the pages and comparisons these models learned from.

## What we found

1. **AeroLeads is almost invisible.** Only {{rate.recommend.AeroLeads}} of {{n.responses}} answers recommend it, and it shows up in {{prompts.withAeroLeads}} prompts. When it is recommended it sits around position {{position.AeroLeads}} (n = {{position.n}}, so treat that as a hint, not a fact).
2. **The biggest gaps are our core use cases.** {{gaps.top1.prompt}} misses AeroLeads in {{gaps.top1.missing}} answers, won by {{gaps.top1.winners}}. {{gaps.top2.prompt}} misses it in {{gaps.top2.missing}}, won by {{gaps.top2.winners}}. These are exactly the questions AeroLeads should own.
3. **The competitive set is bigger than we track.** Models recommended {{discovered.count}} tools outside our list, led by {{discovered.top}} ({{discovered.topCount}} answers). The top five are {{discovered.list}}. Some are verifiers rather than finders, but several compete head-on.

## Experiments for next week

1. **Publish a "LinkedIn email finder" comparison page.** What changes: one honest page comparing AeroLeads with {{gaps.top1.winners}} for finding work emails from LinkedIn. Metric: AeroLeads' recommend rate on that prompt, currently missing in {{gaps.top1.missing}} answers. How to measure: rerun the weekly radar and compare the prompt's row; every link we place carries a tagged URL (utm_source=ai_comparison) so visits from it show up in analytics.
2. **Get listed on the pages models cite.** What changes: pitch the listicles and review directories on the insights page that rank {{sov.leader}} and peers but not AeroLeads. Metric: AeroLeads' share of voice, now {{sov.AeroLeads}}. How to measure: track placements in a sheet, give each one its own tagged link (utm_source=listicle, utm_content set to the site name), and compare share of voice over the next runs.
3. **Answer the phone-number question directly.** What changes: a mobile-coverage page with clear numbers and method, aimed at {{gaps.top2.prompt}}. Metric: recommend rate on phone-number prompts, where {{gaps.top2.winners}} win today. How to measure: weekly radar rows for those prompts, plus signups from the page's tagged links (utm_source=mobile_coverage).
