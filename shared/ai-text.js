"use strict";
window.UnifyAIText = {
  normaliseReply(text) {
    // Keep literal escapes in code, URLs and Windows paths intact.
    const pieces = text.split(/(```[\s\S]*?```|`[^`\n]*`|https?:\/\/[^\s]+|[A-Za-z]:\\[^\s]+)/g);
    return pieces.map((piece, index) => {
      if (index % 2) return piece;
      return piece
        .replace(/(?:\\)+r(?:\\)+n|(?:\\)+n/g, "\n")
        // Some replies use /n before numbered/bulleted lines. Do not alter prose or URLs.
        .replace(/(?:\/n)+(?=\s*(?:\d+[.)]\s|[-*\u2022]\s))/g, "\n");
    }).join("");
  },
};
