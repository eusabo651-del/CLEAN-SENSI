import { listLicenses } from "../server/licenses-api";

export default async function licenseModuleProbe(_req: any, res: any) {
  try {
    const rows = await listLicenses();
    res.statusCode = 200;
    res.setHeader("content-type", "application/json; charset=utf-8");
    res.end(JSON.stringify({ ok: true, count: rows.length, rows }));
  } catch (error) {
    res.statusCode = 500;
    res.setHeader("content-type", "application/json; charset=utf-8");
    res.end(JSON.stringify({ ok: false, name: error instanceof Error ? error.name : typeof error, error: error instanceof Error ? error.message : String(error) }));
  }
}
