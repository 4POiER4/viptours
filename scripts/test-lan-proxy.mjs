import { createServer, request } from "node:http";
import { once } from "node:events";

// Exercise an insecure browser context without publishing a test DB on the LAN.
export async function testLanProxy(port) {
  const host = "192.168.56.10:" + port;
  const server = createServer((req, res) => {
    if (
      req.headers.host !== host ||
      !req.url.startsWith("http://" + host + "/")
    ) {
      return res.writeHead(403).end();
    }
    const headers = { ...req.headers };
    delete headers["proxy-connection"];
    const forward = request(
      {
        host: "127.0.0.1",
        port,
        headers,
        method: req.method,
        path: req.url.slice(("http://" + host).length),
      },
      (reply) => {
        res.writeHead(reply.statusCode, reply.headers);
        reply.pipe(res);
      },
    );
    forward.on("error", () => res.destroy());
    req.pipe(forward);
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  server.unref();
  return {
    proxy: { server: "http://127.0.0.1:" + server.address().port },
    hostname: "192.168.56.10",
    close: () => server.close(),
  };
}
