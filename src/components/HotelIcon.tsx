const paths = {
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6",
  guests:
    "M11 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M1 20v-2c0-6 13-6 13 0v2M15 4a3.5 3.5 0 0 1 0 7M17 14q6 0 6 6",
  bed: "M2 5v15M22 20v-8a3 3 0 0 0-3-3h-8v6M2 15h20M8 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0",
  chat: "M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-5 4v-4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2M7 9h10M7 13h6",
  clock: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2",
  moon: "M20 15a9 9 0 0 1-11-11 9 9 0 1 0 11 11Z",
  arrow: "M4 12h16m-7-7 7 7-7 7",
  calendar:
    "M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2M7 3v4M17 3v4M3 10h18M9 15l2 2 4-4",
  car: "M3 11l2-5a2 2 0 0 1 2-1h10a2 2 0 0 1 2 1l2 5M3 11h18v7H3zM5 18v2M19 18v2M6 14h2M16 14h2",
};
export function HotelIcon({
  name,
  size = 20,
}: {
  name: keyof typeof paths;
  size?: number;
}) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}
