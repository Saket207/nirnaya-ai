import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Compass } from 'lucide-react';

export default function NotFoundPage() {
  return (
    <div className="grain flex min-h-screen flex-col items-center justify-center bg-night p-6 text-center">
      <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-ink text-lilac shadow-print-lilac">
        <Compass className="h-8 w-8" />
      </div>
      <div className="num text-6xl font-bold text-ink">404</div>
      <h1 className="mt-2 text-lg font-bold text-ink">This page isn't on the org chart</h1>
      <p className="mt-2 max-w-sm text-[14px] text-stone">The link may be old, or the page needs a different role.</p>
      <div className="mt-6 flex gap-3">
        <Link to="/start" className="btn-primary"><ArrowLeft className="h-4 w-4" /> Back to my workspace</Link>
        <Link to="/" className="btn-ghost">Home</Link>
      </div>
    </div>
  );
}
