// Free text that must say something in words: at least one letter, so "12345" or "12-34" is refused. Digits mixed
// with words ("Bill 42 lost") are fine, and an empty field is left to the field's own rules. `original` is the saved
// value on an edit, so text saved before this rule can stay as it is. The server checks the same way
// (optionalTextWithLetters).
export function lettersRequiredError(value, message, original) {
  const text = (value ?? '').trim();
  if (!text || (original != null && text === original)) return undefined;
  return /\p{L}/u.test(text) ? undefined : message;
}

export const DRIVER_NAME_NUMBERS_ONLY = "Driver name can't be only numbers. Enter the driver's name.";
export const NOTES_NUMBERS_ONLY = "Notes can't be only numbers. Write the note in words.";
