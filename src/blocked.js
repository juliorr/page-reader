const CHALLENGE = /captcha|robot check|are you a robot|no eres un robot|access denied|unusual traffic|verify you are human|just a moment|click the button below to continue shopping|haz clic en el botón de abajo para continuar comprando/i;
const SHORT_PAGE = 1500;

/** Heuristic: long pages may mention these phrases legitimately, so only short text counts. */
export function looksBlocked({ status, title, text }) {
  if (status !== null && status >= 400) return true;
  return CHALLENGE.test(title) || (text.length < SHORT_PAGE && CHALLENGE.test(text));
}
