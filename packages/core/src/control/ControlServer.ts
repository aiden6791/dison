import { randomBytes, timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";
import type { Server as HttpServer, IncomingMessage, ServerResponse } from "node:http";
import { rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

import type { Server } from "../Server.js";

export class ControlServer {
  private readonly token = randomBytes(32).toString("hex");
  private readonly endpoint: string;
  private readonly http: HttpServer;
  private published = false;

  public constructor(
    root: string,
    private readonly core: Server,
    private readonly shutdown: () => void,
  ) {
    this.endpoint = join(root, "runtime", "control.json");
    this.http = createServer((request, response) => this.handle(request, response));
    this.http.requestTimeout = 3000;
    this.http.headersTimeout = 3000;
    this.http.keepAliveTimeout = 1000;
    this.http.maxConnections = 16;
  }

  public async start(): Promise<void> {
    const temporary = `${this.endpoint}.${this.token.slice(0, 12)}.tmp`;

    try {
      await new Promise<void>((resolve, reject) => {
        this.http.once("error", reject);
        this.http.listen(0, "127.0.0.1", () => {
          this.http.removeListener("error", reject);
          resolve();
        });
      });

      const address = this.http.address();

      if (!address || typeof address === "string") {
        throw new Error("Invalid control address");
      }

      await writeFile(temporary, JSON.stringify({ port: address.port, token: this.token }), {
        flag: "wx",
        mode: 0o600,
      });

      await rename(temporary, this.endpoint);
      this.published = true;
    } catch (error) {
      await this.close();
      throw error;
    } finally {
      await rm(temporary, { force: true });
    }
  }

  public async close(): Promise<void> {
    try {
      if (this.http.listening) {
        const closed = new Promise<void>((resolve, reject) => {
          this.http.close((error) => (error ? reject(error) : resolve()));
        });

        this.http.closeAllConnections();
        await closed;
      }
    } finally {
      if (this.published) {
        await rm(this.endpoint, { force: true });
        this.published = false;
      }
    }
  }

  private handle(request: IncomingMessage, response: ServerResponse): void {
    const expected = Buffer.from(`Bearer ${this.token}`);
    const supplied = Buffer.from(request.headers.authorization ?? "");

    response.setHeader("Content-Type", "application/json");
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("Connection", "close");

    if (supplied.length !== expected.length || !timingSafeEqual(expected, supplied)) {
      response.writeHead(401).end('{"error":"Unauthorized"}');
      return;
    }

    if (request.method === "GET" && request.url === "/status") {
      response.end(JSON.stringify(this.core.getHealth()));
      return;
    }

    if (request.method === "POST" && request.url === "/stop") {
      response.writeHead(202).end('{"accepted":true}', this.shutdown);
      return;
    }

    if (request.method === "POST" && request.url === "/reload") {
      void this.core.reloadPlugins().then(
        (plugins) => {
          if (!response.destroyed) {
            response.end(JSON.stringify({ plugins }));
          }
        },
        () => {
          if (!response.destroyed) {
            response
              .writeHead(409)
              .end('{"error":"Reload rejected or completed with failures; check status and logs"}');
          }
        },
      );
      return;
    }

    const management = request.url?.match(
      /^\/plugin\/(enable|disable|reload)\/([A-Za-z][A-Za-z0-9_-]{0,63})$/,
    );
    if (request.method === "POST" && management) {
      const operation = management[1] as "enable" | "disable" | "reload";
      void this.core.managePlugin(operation, management[2]!).then(
        (plugins) => {
          if (!response.destroyed) {
            response.end(JSON.stringify({ plugins }));
          }
        },
        () => {
          if (!response.destroyed) {
            response
              .writeHead(409)
              .end(
                JSON.stringify({
                  error: "Plugin management rejected or failed; check status and logs",
                }),
              );
          }
        },
      );
      return;
    }

    response.writeHead(404).end('{"error":"Unknown command"}');
  }
}
