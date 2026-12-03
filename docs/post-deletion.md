# Deleting your community posts

Your own post cards show compact **Edit** and **Delete** controls directly in the list, including service boards, saved results, and **My posts**. Closed posts show Delete only. The same controls remain available inside post details. A compact confirmation names the post and explains the effect. **Keep post** receives initial focus. Escape cancels. The backend is called only after **Delete post** is confirmed. A failed request leaves the dialog open with an error so the user can retry.

Only the signed-in author can delete a post. The server checks ownership inside a transaction, independently of whether a button is visible. Active and closed posts can be deleted. No schema migration or wider database privileges are required.

Deletion clears the post's title, body, city, price, and activity date, and marks its row `deleted`. The post disappears from public results, My posts, saved results, replies, and AI retrieval. Saves, RSVPs, and post votes are removed. Open contact/rental requests are cancelled. Existing private request conversations remain accessible to their participants as read-only history, with `[Deleted post]` replacing the original title.

This is not a full data-erasure workflow: the minimal post row, other people's replies, reports, and prior private messages remain in the database. Existing AI conversations may contain previously discussed material. There is no product restore action; the confirmation states that deletion cannot be undone. Close post remains the lighter option for taking a listing off public results while retaining its content.

Integration coverage includes guest and foreign-account rejection, unchanged content after denied deletion, active and closed post deletion, removal from saved and owner lists, cancelled requests, read-only private conversations, safe repeated deletion, and invalid identifiers. Browser checks cover mobile sizing and cancellation without deletion.
