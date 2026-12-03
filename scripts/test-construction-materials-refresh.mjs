import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const source = readFileSync(new URL("../src/api/construction.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true },
});

const cache = new Map();
const requests = [];
let reachable = true;
let balance = 100;
let failPath;
const mocks = {
  "@react-native-async-storage/async-storage": {
    getItem: async (key) => cache.get(key),
    setItem: async (key, value) => cache.set(key, value),
  },
  "./mahal": {
    call: async (_method, path) => {
      requests.push(path);
      if (!reachable || failPath === path) return { ok: false, message: "Network Error" };
      const data = path.endsWith("/Stock") ? [{ balance }] : path.endsWith("/Materials") ? { items: [] } : [];
      return { ok: true, status: 200, data };
    },
  },
};
const api = {};
runInNewContext(outputText, { exports: api, require: (name) => mocks[name] ?? {} });

await api.getMaterialsOverview(7);
assert.equal(requests.length, 3);
requests.length = 0;
api.markOffline();

const [cached] = await api.getMaterialsOverview(7);
assert.equal(cached.fromPhone, true);
assert.equal(cached.data[0].balance, 100);
assert.equal(requests.length, 0, "ordinary offline reads should keep using the saved copy");

reachable = false;
const unavailable = await api.getMaterialsOverview(7, true);
assert.deepEqual(requests.splice(0), ["Construction/Stock"], "only one request should probe an unavailable server");
assert.ok(unavailable.every((result) => result.fromPhone));

reachable = true;
balance = 115;
const recovered = await api.getMaterialsOverview(7, true);
assert.deepEqual(requests.splice(0), ["Construction/Stock", "Construction/MaterialTxns", "Construction/Materials"]);
assert.equal(recovered[0].data[0].balance, 115);
assert.ok(recovered.every((result) => !result.fromPhone));
assert.equal(api.likelyOffline(), false);

failPath = "Construction/MaterialTxns";
const partial = await api.getMaterialsOverview(7);
assert.equal(partial[0].fromPhone, undefined);
assert.equal(partial[1].fromPhone, true, "the offline indicator must remain valid for cached entries");

console.log("Construction Materials cache, retry and recovery checks passed.");
