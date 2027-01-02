// Existing demo databases point to placeholder files that were never shipped.
export const demoImages: Record<string, string> = {
  "garden-courtyard-king":
    "https://images.unsplash.com/photo-1618773928121-c32242e63f39?auto=format&fit=crop&w=1600&q=85",
  "pinecrest-canopy-suite":
    "https://images.unsplash.com/photo-1566665797739-1674de7a421a?auto=format&fit=crop&w=1600&q=85",
  "artisan-loft-studio":
    "https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=1600&q=85",
  "conservatory-penthouse":
    "https://images.unsplash.com/photo-1578683010236-d716f9a3f461?auto=format&fit=crop&w=1600&q=85",
};

export function roomImage(room: { slug: string; imageUrl: string }) {
  return room.imageUrl.startsWith("/images/rooms/") &&
    Object.hasOwn(demoImages, room.slug)
    ? demoImages[room.slug]
    : room.imageUrl;
}

// Illustrative Unsplash sources: https://images.unsplash.com/photo-{id}
const illustrations: Record<string, [string, string][]> = {
  "garden-courtyard-king": [["1468327768560-75b778cbb551", "Garden flowers"], ["1510591509098-f4fdc6d0ff04", "Espresso"]],
  "artisan-loft-studio": [["1556912172-45b7abe8b7e1", "Kitchen inspiration"], ["1494438639946-1ebd1d20bf85", "Desk light"]],
  "pinecrest-canopy-suite": [["1441974231531-c6227db76b6e", "Woodland setting"], ["1620626011761-996317b8d101", "Soaking tub"]],
  "conservatory-penthouse": [["1464822759023-fed622ff2c3b", "Mountain landscape"], ["1470252649378-9c29740c9fa8", "Sunrise over the hills"]],
};

export function roomGallery(room: { name: string; slug: string; imageUrl: string }) {
  const original = roomImage(room);
  const demo = original === demoImages[room.slug];
  const cover = demo ? "/rooms/" + original.split("photo-")[1].split("?")[0] + ".jpg" : original;
  return [
    { src: cover, label: room.name },
    ...(illustrations[room.slug] ?? []).map(([id, label]) => ({
      src: "/rooms/" + id + ".jpg",
      label,
    })),
  ];
}
