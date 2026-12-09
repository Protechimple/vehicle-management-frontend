import { useTheme } from '../context/ThemeContext';
import { Moon, Sun } from 'lucide-react';

const TONES = {
  header: 'text-steel-500 hover:bg-steel-100 hover:text-steel-900',
  nav: 'text-nav-300 hover:bg-white/10 hover:text-white',
};

export default function ThemeToggle({ tone = 'header', className = '' }) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';
  const label = isDark ? 'Switch to light mode' : 'Switch to dark mode';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      title={label}
      aria-pressed={isDark}
      className={`rounded p-1.5 transition-colors ${TONES[tone]} ${className}`}
    >
      {isDark ? <Sun aria-hidden="true" className="size-4.5" /> : <Moon aria-hidden="true" className="size-4.5" />}
    </button>
  );
}
