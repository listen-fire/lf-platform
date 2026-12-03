import type { Chapter } from '../types';

export const installing: Chapter = {
  id: 'installing',
  title: 'Installing, calling, and what the platform does',
  content: `## Installing, calling, and what the platform does

### Install

1. A team admin opens the **Plugins** page and chooses **Add your own**.
2. They paste the server's address and secret, and say how it checks the
   secret: bearer (the default) or a shared secret header.
3. The platform reads the manifest and lists what the server offers: each
   call, its arguments, and its output. Check it.
4. Install. The package now appears in the Plugins page.

Installing is refused when:

- another module your team installed already serves plugins under the package
  name, or the name starts \`@lf/\` or \`@lf-platform/\`
- a plugin's name is already taken by Listen-Fire's own plugins or by another
  module your team installed. Rename the plugin on the server.
- the checker cannot read a plugin's spec
- the address is not public HTTPS, or the server redirects
- the server declares credentials, because plugins that need a person's own
  sign in are not supported yet

### Call it

Anyone on the team can import it by package and call a plugin by its camel
case name:

\`\`\`
import { \`@acme/words\` as words } from plugins
initials = words.initials(name)
\`\`\`

Team plugins are available to automations on the current language release
only; an automation pinned to an earlier release does not see them until it is
upgraded.

### Refresh and remove

- **Refresh** reads the manifest again, so a changed spec takes effect.
- **Remove** takes the package away.

Both first list the saved automations that would break, or that could not be
checked. A call to a plugin that is gone or changed fails the check.

### On the hosted platform

- **Cost.** A plugin declared \`priced: true\` may spend money. What a call
  answers as \`costMicrodollars\` counts toward the run's cost limit.
- **Files.** Files a plugin answers are stored under the team's storage.
- **Pure answers.** A pure plugin's answer is kept for its \`maxAgeSeconds\`,
  and never more than five minutes. There is no way to clear one early.
- **Timeouts.** A call that takes longer than 120 seconds fails. A pure plugin
  used in a filter has 10 seconds.
- **Sign in.** Plugins that need a person's own sign in are not supported
  yet.`,
};
