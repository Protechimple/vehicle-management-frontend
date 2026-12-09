import useAuthedImage from '../hooks/useAuthedImage';
import { CarFront } from 'lucide-react';

function PlaceholderIcon() {
  return (
    <CarFront aria-hidden="true" strokeWidth={1.6} className="size-1/2 max-h-8 max-w-8 text-steel-300" />
  );
}

// One asset photo, or a vehicle outline when there is none. className sets its size and shape.
export default function AssetPhoto({ assetType, assetId, photoId, size = 'thumb', alt = '', className = '', fit = 'cover' }) {
  const { url } = useAuthedImage(assetType, assetId, photoId, size);

  return (
    <div className={`flex items-center justify-center overflow-hidden bg-steel-100 ${className}`}>
      {url ? (
        <img src={url} alt={alt} className={`size-full ${fit === 'contain' ? 'object-contain' : 'object-cover'}`} />
      ) : (
        <PlaceholderIcon />
      )}
    </div>
  );
}
