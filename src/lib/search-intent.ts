import type { Intent, Plan } from "@/types/planner";

// Only an explicit relaxation may remove a saved restriction. Model output
// can add requirements but an omitted or default false never clears one.
export function requirements(text: string, prior: Plan["context"], intent: Intent) {
  const negated = /\b(?:do not|don't|don’t|never|cannot|can't)\s+(?:allow|drop|remove|forget|lift|clear)\b/i.test(text);
  const relaxBeds = !negated && /\b(?:sharing is (?:fine|ok|okay|allowed)|(?:drop|remove|forget) (?:the )?separate (?:adult )?beds?|separate beds (?:are )?(?:optional|not required))\b/i.test(text);
  const relaxRooms = !negated && /\b(?:allow (?:multiple|two|more) rooms|(?:two|multiple|2) rooms (?:are )?(?:fine|ok|okay|allowed)|remove (?:the )?(?:one|single)[ -]room (?:limit|requirement))\b/i.test(text);
  const allowAlternatives = /\b(?:show|include|allow|suggest) (?:me )?alternatives\b/i.test(text) && !/\b(?:don't|do not|no|never)\b/i.test(text);
  const noAlternatives = /\b(?:no alternatives|(?:do not|don't|don’t|never) (?:suggest|include|show|offer) alternatives|mandatory|absolute (?:total )?limit|only show|firm requirement|exact matches only|must have)\b/i.test(text);
  const singleRoom = !relaxRooms && (prior.singleRoom || intent.singleRoom ||
    /\b(?:(?:one|1|single) room only|only (?:one|1) room|need (?:one|1|a single) room|one-room limit)\b/i.test(text));
  const separateBeds = !relaxBeds && (prior.separateBeds || intent.separateBeds ||
    /\b(?:separate (?:adult )?beds?|no sharing|not shared beds|own beds?)\b/i.test(text));
  const exactOnly = !allowAlternatives && (prior.exactOnly || intent.exactOnly || noAlternatives);
  return {
    ...(singleRoom && { singleRoom: true }),
    ...(separateBeds && { separateBeds: true }),
    ...(exactOnly && { exactOnly: true }),
  };
}

export function totalStayRequest(text: string) {
  if (!/\$|\b(?:usd|dollars?|budget|maximum|limit|spend|price|cost)\b/i.test(text)) return false;
  if (/\b(?:per|a|each) night\b/i.test(text) && !/\bnot (?:\$[\d,]+ )?(?:per|a|each) night\b/i.test(text)) return false;
  return /\b(?:both nights combined|(?:entire|whole|full) (?:[\w-]+ )?stay|total (?:stay |trip )?budget|stay total|all nights combined|for (?:both|all) nights)\b/i.test(text) ||
    /\$\s*[\d,]+ total\b(?! (?:per|a|each) night)/i.test(text);
}

export function recallSearch(text: string) {
  return /^(?:please )?(?:show|find|list|repeat|bring back|go back to)\b.*\b(?:original|current|saved|previous) (?:stay|rooms?|search|options?|results?)\b/i.test(text)
    && !/\$|\b(?:instead|change|except|but|add|remove|under|for \d+)\b/i.test(text);
}
