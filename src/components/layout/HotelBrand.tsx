import Link from "next/link";

export function HotelBrand() {
  return (
    <Link className="brand" href="/">
      <svg
        width="40"
        height="50"
        viewBox="0 0 44 54"
        aria-hidden="true"
        stroke="currentColor"
        strokeWidth="1.5"
        fill="none"
      >
        <path
          d="M4 46V22a18 18 0 1 1 36 0v24Z"
          stroke="var(--brand-arch, var(--action))"
        />
        <path d="M22 49V12l-6 12 6-4 6 4-6-12M19 22l-8 11 11-6 11 6-8-11M17 30 7 43l15-8 15 8-10-13" />
      </svg>
      <span>
        Pinecrest<small>Boutique Hotel</small>
      </span>
    </Link>
  );
}
