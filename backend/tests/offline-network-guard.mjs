import { syncBuiltinESMExports } from "node:module";
import net from "node:net";
import tls from "node:tls";
import dgram from "node:dgram";
import dns from "node:dns";

const blocked = () => { throw new Error("Network is disabled in fixture tests"); };
globalThis.fetch = async () => blocked();
globalThis.WebSocket = class { constructor() { blocked(); } };
net.connect = net.createConnection = net.Socket.prototype.connect = blocked;
tls.connect = dgram.createSocket = blocked;
dns.lookup = dns.resolve = dns.promises.lookup = dns.promises.resolve = blocked;
syncBuiltinESMExports();
