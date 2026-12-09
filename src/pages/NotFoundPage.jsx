import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ArrowLeft, LogIn, MapPinOff } from 'lucide-react';
import { ActionLabel } from '../components/ui';

export default function NotFoundPage() {
  const { isAuthenticated } = useAuth();
  const destination = isAuthenticated ? '/dashboard' : '/login';

  return (
    <div className="flex min-h-screen items-center justify-center bg-steel-100 px-4">
      <div className="w-full max-w-md rounded border border-steel-200 bg-surface px-7 py-8 text-center">
        <span className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-brand-50 text-brand-600">
          <MapPinOff aria-hidden="true" className="size-6" />
        </span>
        <h1 className="text-lg font-semibold text-steel-900">Page not found</h1>
        <p className="mt-2 text-steel-500">
          That address does not match any page in this application.
        </p>
        <Link
          to={destination}
          className="mt-5 inline-block font-semibold text-brand-600 hover:underline"
        >
          <ActionLabel icon={isAuthenticated ? ArrowLeft : LogIn}>{isAuthenticated ? 'Back to dashboard' : 'Go to sign in'}</ActionLabel>
        </Link>
      </div>
    </div>
  );
}
