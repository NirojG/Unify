# UnifyAI alongside services

Jobs and the community dashboard offer a small **Ask UnifyAI** launcher. It opens a compact chat without navigating away. Closing it preserves filters, scroll position, and the mounted chat. A page reload starts a fresh panel; signed-in conversations remain available in History.

On Jobs, **Ask AI about this job** prepares a question with the public advert's title, employer, location, and a bounded description excerpt. The question is visible and editable before the user sends it. Selecting another job starts a fresh conversation in the panel. Nothing is sent to the AI provider just by opening the panel. This does not read a private profile or synchronise saved jobs: job bookmarks still belong to the browser.

The panel reuses the existing AI page with `embed=service`. Account access, saved history, response sources, and provider error handling use the same backend as full chat. **Open full chat** opens the current saved conversation when one exists. History can also restore earlier conversations.

`shared/assistant.js` owns the native dialog and lazy iframe. `apps/ai/ai.js` accepts context only from its parent on the same origin. Messages from the iframe are checked against both its window and origin. Advert text is carried as a user question, never a hidden system instruction. Public descriptions can still be inaccurate; users must check the original advert. Older deployments on separate hosts open full chat instead of attempting unsupported embedding.

The panel is at most 420 pixels wide on desktop, fits the mobile viewport, and uses the existing Unify colours. Escape, the close control, and backdrop dismissal return to the service. Motion respects reduced-motion preferences. There is no wake-word listener or automatic microphone activation.

Validation: local desktop and 390-pixel viewport inspection; listing draft delivery; search and draft retention after closing/reopening; no browser console errors during that flow. Live provider and cPanel verification are recorded in the deployment report.
