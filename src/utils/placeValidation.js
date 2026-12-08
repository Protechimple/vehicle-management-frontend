// Name and location rules for sites and fuel stations.
// Keep in step with requireLettersOnlyName / optionalLocation in the backend's src/utils/validation.js.
// `original` is the value already saved: a record saved before these rules can be edited without being forced to change it.

const LETTERS_ONLY_NAME = /^\p{L}[\p{L}\p{M}]*( [\p{L}\p{M}]+)*$/u;
const LOCATION_CHARACTERS = /^[\p{L}\p{M}0-9 .,&'()/#–-]+$/u;

export function tidyName(value) {
  return value.trim().replace(/\s+/g, ' ');
}

export function validateLettersOnlyName(value, label, original) {
  const name = tidyName(value);
  if (!name) return `Enter the ${label.toLowerCase()}.`;
  if (original != null && name === original) return undefined;
  if (/\d/.test(name)) return `${label} cannot contain numbers. Use letters only.`;
  if (!LETTERS_ONLY_NAME.test(name)) return `${label} can only contain letters and spaces, with no symbols.`;
  return undefined;
}

export function validateLocation(value, original) {
  const location = value.trim();
  if (!location) return undefined;
  if (original != null && location === original) return undefined;
  if (location.length < 3) return 'Location must be at least 3 characters.';
  if (!/^[\p{L}0-9]/u.test(location)) return 'Location must start with a letter or number.';
  if (!/\p{L}/u.test(location)) return 'Location must include a place name, not only numbers or symbols.';
  if (!LOCATION_CHARACTERS.test(location)) return "Location can only use letters, numbers, spaces and . , & ' ( ) / # -";
  return undefined;
}
