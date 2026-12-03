"use strict";
// Original, code-native outline icons. Each service keeps one distinct symbol.
window.UnifyIcons = {
  paths: {
    people: '<circle cx="9" cy="8" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3M16 5a3 3 0 0 1 0 6M18 15a5 5 0 0 1 3 4v2"/>',
    inbox: '<path d="M4 4h16v16H4zM4 12h5l2 3h2l2-3h5"/><path d="M8 8h8"/>',
    bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',
    home: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
    jobs: '<rect x="3" y="7" width="18" height="14" rx="3"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12c5 4 13 4 18 0M12 12v4"/>',
    ai: '<path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5L12 3ZM20 3v4M18 5h4"/>',
    housing:
      '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 21v-4h6v4M9 7h1M14 7h1M9 11h1M14 11h1M3 21h18"/>',
    forum:
      '<path d="M15 15H8l-5 4V6a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3Z"/><path d="M8 18h8l5 3V10M7 7h8M7 11h5"/>',
    market:
      '<path d="m5 7-2 4v2h18v-2l-2-4H5ZM5 13v8h14v-8M9 21v-5h6v5M5 7V3h14v4M8 7l-1 6M16 7l1 6M12 7v6"/>',
    activities:
      '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4M17 3v4M3 10h18m-13 6 3 3 5-6"/>',
    freecycle:
      '<path d="M4 10a8 8 0 0 1 14-4l2 2M20 3v5h-5M20 14A8 8 0 0 1 6 18l-2-2M4 21v-5h5"/>',
    rentals:
      '<circle cx="8" cy="9" r="5"/><path d="m12 12 9 9M16 16l3-3M19 19l3-3M6 7h.01"/>',
    health:
      '<path d="M20.5 5.5a5 5 0 0 0-7 0L12 7l-1.5-1.5a5 5 0 0 0-7 7L12 21l8.5-8.5a5 5 0 0 0 0-7Z"/><path d="M12 10v6M9 13h6"/>',
    gigs: '<path d="m14 2-9 12h7l-2 8 9-12h-7l2-8Z"/>',
    saved: '<path d="M6 3h12v18l-6-4-6 4V3Z"/>',
    mine: '<path d="M14 3H5v18h14V8l-5-5ZM14 3v5h5M8 12h8M8 16h6"/>',
    requests:
      '<rect x="3" y="5" width="18" height="15" rx="3"/><path d="m3 7 9 7 9-7"/>',
    profile:
      '<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a7 7 0 0 1 7-7h2a7 7 0 0 1 7 7v2"/>',
    studies:
      '<path d="m2 8 10-5 10 5-10 5L2 8ZM6 10v7c4 3 8 3 12 0v-7M22 8v8"/>',
    moderation: '<path d="M4 22V3h15l-3 5 3 5H4"/>',
  },
  create(name) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "1.65");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    svg.innerHTML = this.paths[name] || this.paths.home;
    return svg;
  },
  mount(root = document) {
    root
      .querySelectorAll("[data-icon]")
      .forEach((element) =>
        element.replaceChildren(this.create(element.dataset.icon)),
      );
  },
};
UnifyIcons.mount();
