import { redirect } from "next/navigation";
import { RND_THEMES } from "@/lib/rnd";

interface PageProps {
  params: Promise<{ theme: string }>;
}

// /rnd/<theme> is shorthand for the theme's demo. A real R&D page
// (app/rnd/<name>/page.tsx) is a static segment and wins over this route, so
// new pages need no registration. An unknown name goes to the index.
export function generateStaticParams(): { theme: string }[] {
  return RND_THEMES.map((t) => ({ theme: t.slug }));
}

export default async function RndThemeShorthandPage({ params }: PageProps): Promise<never> {
  const { theme } = await params;
  const known = RND_THEMES.some((t) => t.slug === theme);
  redirect(known ? `/rnd/${theme}/demo` : "/rnd");
}
