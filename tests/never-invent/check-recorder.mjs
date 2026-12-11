import { JSDOM, VirtualConsole, ResourceLoader } from "jsdom";
class LocalOnly extends ResourceLoader { fetch(url, o) { return url.startsWith("http://127.0.0.1") ? super.fetch(url, o) : null; } }
process.on("unhandledRejection", () => {}); process.on("uncaughtException", () => {});
const dom = await JSDOM.fromURL(process.argv[2], { runScripts: "dangerously", resources: new LocalOnly(), pretendToBeVisual: true, virtualConsole: new VirtualConsole(), beforeParse(w) {
  w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
  w.IntersectionObserver = w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }; w.scrollTo = () => {};
} });
await new Promise((r) => { dom.window.addEventListener("load", r); setTimeout(r, 8000); });
await new Promise((r) => setTimeout(r, 1000));
console.log(JSON.stringify({ transcription: dom.window.DENTOMIC_AWS.transcription, chunkedOffered: !!(dom.window.DENTOMIC_API && dom.window.DENTOMIC_API.transcribeUrl) }));
process.exit(0);
