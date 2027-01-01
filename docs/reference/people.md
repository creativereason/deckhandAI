# People and company research

## Your contacts

**People** on the Board lists every company you're pursuing and your contacts at each. The **People** tab on a job lists your contacts at that company, names its postings mention, and LinkedIn searches you run yourself.

Deckhand never signs in to LinkedIn or guesses an email address, and you send every message yourself.

- **Limit to this company** looks up the company's LinkedIn page with one Brave search, or takes a link you paste, so those searches show only people who work there.
- **Find people** searches the web and the company's own pages for recruiters and leaders. It shows its cost first, and lists only people a source names. It needs an AI key, and works best with a Brave Search key.

Contacts need the Supabase database update `20261231120000_contacts.sql`, which runs on the next deploy. A GitHub data repo keeps them in `data/contacts.json`. Removing a contact really deletes it.

## Company brief

The **Company** tab on a job gives you a brief on the employer: what it does, its stage and size, any layoffs, recent news and open roles. It runs only when you press **Research this company**, and shows an estimate first.

- Each fact links to the page it came from. If no page Deckhand read backs a fact up, you see **Not found**. For layoffs, that doesn't mean there were none. Many company sites refuse automated readers, so a fact may come from Wikipedia or a news site instead.
- Sizes from sites that compile company data are marked **Estimate**. If two sources are far apart, you see both.
- Some sites, such as ZoomInfo and Crunchbase, block apps or don't allow automated reading. Deckhand never opens those, and uses only what your search shows about them.
- Recent news covers the last two years. A story with no date is left out.
- Open roles are counted from the company's public Greenhouse, Lever or Ashby job board. Otherwise you get a link to its careers page when Deckhand finds one.
- One brief is saved per company and shows on all its jobs. Press **Refresh** to research it again.
- Wrong company with the same name? Press **Choose another company** and give its website.

It works with a Brave Search key, or with an Anthropic, OpenAI or Grok key that can search the web.
