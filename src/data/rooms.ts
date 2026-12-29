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
