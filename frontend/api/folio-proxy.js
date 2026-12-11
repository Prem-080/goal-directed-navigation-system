const pathParam = "__folio_route";
const requestHeaders = [
  "accept",
  "content-type",
  "cookie",
  "range",
  "if-range",
  "x-guest-session",
];
const responseHeaders = [
  "content-type",
  "content-disposition",
  "content-range",
  "accept-ranges",
  "location",
  "x-content-type-options",
];

export default {
  async fetch(request) {
    const backend = process.env.FOLIO_BACKEND_URL;
    const key = process.env.FOLIO_PROXY_KEY;
    if (!backend || !key) {
      return Response.json(
        { detail: "Folio proxy is not configured." },
        { status: 503 },
      );
    }

    const incoming = new URL(request.url);
    const route = incoming.searchParams.get(pathParam);
    if (!route || incoming.searchParams.getAll(pathParam).length !== 1) {
      return Response.json({ detail: "API route not found." }, { status: 404 });
    }
    incoming.searchParams.delete(pathParam);

    try {
      const upstream = new URL(backend);
      if (
        upstream.protocol !== "https:" ||
        upstream.username ||
        upstream.password
      ) {
        throw new Error("Invalid backend configuration");
      }
      upstream.pathname = "/api/" + route;
      if (!upstream.pathname.startsWith("/api/")) {
        return Response.json({ detail: "Invalid API route." }, { status: 400 });
      }
      upstream.search = incoming.search;
      upstream.hash = "";

      const headers = new Headers({ authorization: "Bearer " + key });
      for (const name of requestHeaders) {
        const value = request.headers.get(name);
        if (value !== null) headers.set(name, value);
      }
      const response = await fetch(upstream, {
        method: request.method,
        headers,
        ...(request.body ? { body: request.body, duplex: "half" } : {}),
        redirect: "manual",
      });

      const outgoing = new Headers({ "cache-control": "private, no-store" });
      for (const name of responseHeaders) {
        const value = response.headers.get(name);
        if (value !== null) outgoing.set(name, value);
      }
      for (const cookie of response.headers.getSetCookie()) {
        outgoing.append("set-cookie", cookie);
      }
      return new Response(response.body, {
        status: response.status,
        headers: outgoing,
      });
    } catch {
      return Response.json(
        { detail: "Could not reach the Folio backend." },
        { status: 502 },
      );
    }
  },
};
