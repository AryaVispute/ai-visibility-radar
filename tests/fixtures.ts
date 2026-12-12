/** Six hand-made answers used by the unit tests. */
export const FIXTURES = {
  /** Aliases: Apollo.io, Hunter.io, Snovio, "Rocket Reach", and AeroLeads in bold Markdown. */
  aliases: `Here are the best email finders for a small agency:

1. **Apollo.io** – big database, generous free tier.
2. Hunter.io – simple domain search.
3. Snovio has a drip-campaign add-on.
4. **AeroLeads** finds emails and phone numbers from LinkedIn.
5. Rocket Reach is pricier but accurate.`,

  /** Word boundaries: "Hunters", "Apollonia", "snowball", "lushly" must not match; "Lusha's" must. */
  boundaries: `Recruiters are often called talent hunters. Apollonia, our SDR, likes Lusha's Chrome extension.
The snowball effect of a lushly designed site won't help. ZoomInfo is the enterprise pick.`,

  /** URLs: a brand inside its own domain link doesn't count; inside a third-party URL it does. */
  urls: `Pricing is listed at https://apollo.io/pricing and https://www.hunter.io/pricing.
For a comparison, read https://www.g2.com/compare/kaspr-vs-lusha before choosing.`,

  /** An answer that recommends competitors but not AeroLeads (a gap). */
  gap: `For verified phone numbers, Lusha and Kaspr are the strongest options in Europe. ZoomInfo is better for US enterprise teams.`,

  /** Warned against plus other brands (SalesQL, Prospeo). */
  warned: `Avoid ZoomInfo if you're on a budget, the contracts are rigid. Try Apollo or SalesQL instead; Prospeo is also decent.`,

  /** Nothing tracked at all. */
  none: `Use a spreadsheet and verify addresses with an SMTP check. LinkedIn Sales Navigator helps find the right people.`,
} as const;
