// Small models often open with a chatty line ("Of course! Here's the next line:") before the lyrics. Those lines
// are dropped and never count toward the line limit. Kept narrow so a lyric like "Sure as the rain" stays.
const LEAD = /^(?:sure|of course|certainly|okay|ok|absolutely|alright|here(?:'s|’s| is| are)?)\b/i;
export function isChatter(line) {
  const s = String(line || '').trim();
  if (!s) return false;
  if (/[:：]$/.test(s)) return true;
  // Section labels ("Verse", "[Chorus]", "(Verse 2)") and lines that are entirely in brackets are not lyrics.
  if (/^[\[(*]*\s*(?:verse|chorus|pre-?chorus|bridge|hook|intro|outro|refrain|break|interlude)\b[\s\d#.:-]*[\])*]*$/i.test(s)) return true;
  if (/^\[.*\]$/.test(s)) return true;
  if (LEAD.test(s) && (/^[a-z’' ]+[!.,]*$/i.test(s) && s.split(/\s+/).length <= 3)) return true;
  return LEAD.test(s) && /\b(?:line|lines|lyric|lyrics|verse|chorus|rhyme|rewrite|rewritten|version)\b/i.test(s);
}
