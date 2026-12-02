// Terugval voor "Delen naar BUSBIB" als de service worker (nog) niet actief is.
// Tekst en links gaan naar de zoekbalk; een gedeelde foto opent het insturen-formulier.
export async function onRequestPost({ request }) {
  const origin = new URL(request.url).origin;
  try {
    const form = await request.formData();
    const hasPhoto = form.getAll("photo").some((item) => item && typeof item === "object" && /^image\//i.test(item.type || ""));
    if (hasPhoto) return Response.redirect(`${origin}/?action=upload&source=share`, 303);
    const target = new URL("/", origin);
    for (const key of ["shared_title", "shared", "shared_url"]) {
      const value = form.get(key);
      if (typeof value === "string" && value.trim()) target.searchParams.set(key, value.slice(0, 500));
    }
    return Response.redirect(target.href, 303);
  } catch (error) {
    return Response.redirect(`${origin}/`, 303);
  }
}

export function onRequestGet({ request }) {
  return Response.redirect(new URL("/", request.url).href, 302);
}
