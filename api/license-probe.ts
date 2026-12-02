export default async function licenseProbe(_req: any, res: any) {
  try {
    const response = await fetch("https://purpouwebdevdiscldcl.discloud.dev/licencas", {
      headers: { accept: "application/json" },
      cache: "no-store",
    });
    const text = await response.text();
    res.statusCode = response.ok ? 200 : 502;
    res.setHeader("content-type", "application/json; charset=utf-8");
    res.end(JSON.stringify({ ok: response.ok, status: response.status, body: JSON.parse(text) }));
  } catch (error) {
    res.statusCode = 500;
    res.setHeader("content-type", "application/json; charset=utf-8");
    res.end(JSON.stringify({ ok: false, error: error instanceof Error ? error.message : String(error) }));
  }
}
