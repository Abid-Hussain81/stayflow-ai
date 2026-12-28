const content = [
  "Check-in begins at 3:00 PM. Direct-booking guests may request a 1:00 PM late checkout, subject to availability.",
  "Complimentary crib setup is available for family suites. Add a special request during checkout.",
  "Holds last 30 minutes. Opening Stripe Checkout starts a single 31-minute payment window. You can release your own holds from this browser before they expire.",
  "Private airport pickup is optional. Request it during checkout. The Conservatory Penthouse includes pickup.",
] as const;

export const policies = [
  { category: "arrival", title: "Check-in and late checkout", content: content[0], keywords: ["departure", "arrival", "leave", "time", "early", "late", "checkout", "checkin"] },
  { category: "family", title: "Cribs for families", content: content[1], keywords: ["baby", "infant", "cot", "child", "children", "toddler", "crib", "cribs"] },
  { category: "booking", title: "Holds and payment", content: content[2], keywords: ["expire", "hold", "reserve", "reservation", "pay", "stripe", "release"] },
  { category: "transport", title: "Airport pickup", content: content[3], keywords: ["transfer", "shuttle", "taxi", "ride", "airport", "pickup", "penthouse"] },
];

export const hotelPolicies = policies.map(policy => policy.content);
