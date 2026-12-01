import type { ReactNode } from 'react';

interface TiltCardProps {
  children: ReactNode;
  className?: string;
}

/**
 * Tactile editorial card with subtle surface lift and hairline top rim.
 */
export default function TiltCard({ children, className = '' }: TiltCardProps) {
  return (
    <div
      className={`relative transition-transform duration-200 ease-out hover:-translate-y-0.5 ${className}`}
    >
      {children}
    </div>
  );
}
