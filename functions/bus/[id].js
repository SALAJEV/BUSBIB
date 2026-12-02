// Oud adres /bus/ID → vast adres /voertuig/ID.
export function onRequest({ request, params }) {
  const id = encodeURIComponent(decodeURIComponent(String(params?.id || "")).trim());
  return Response.redirect(new URL(`/voertuig/${id}`, request.url).href, 301);
}
