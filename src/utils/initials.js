// "Ravi Kumar Patil" -> "RK": the first letters of the first two words, for avatar circles.
export function initialsOf(name = '') {
  return (name ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');
}
