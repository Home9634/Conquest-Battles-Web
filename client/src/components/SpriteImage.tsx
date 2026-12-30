import { useEffect, useState } from 'react';

interface Props {
  src: string;
  alt: string;
  fallback: string;
  className?: string;
}

export function SpriteImage({ src, alt, fallback, className = 'w-12 h-12' }: Props) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (failed) {
    return (
      <div
        className={`${className} flex items-center justify-center border border-neutral-700 bg-neutral-950 text-[10px] text-neutral-400 uppercase text-center px-1 select-none`}
      >
        {fallback}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      onError={() => setFailed(true)}
      className={`${className} object-contain [image-rendering:pixelated] select-none`}
    />
  );
}