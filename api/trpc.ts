export default async function handler(_req: any, res: any) {
  res.statusCode = 401;
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.end(JSON.stringify({ error: { json: { message: "Sessão administrativa inválida", code: -32001, data: { code: "UNAUTHORIZED", httpStatus: 401 } } } }));
}
